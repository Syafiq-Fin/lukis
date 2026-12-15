//! Native batch export. Only verified files from this renderer can bypass preflight.
use crate::cli::{check_file, parse_svg, png, replace};
use lukis::{load_csv, make_scene, render};
use resvg::usvg;
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, env, fs, io, path::Path, thread};

type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;
const INDEX: &str = ".lukis-cache-v1";
const MAX_JOBS: usize = 4;

#[derive(Clone, Deserialize, Serialize, PartialEq)]
struct Entry {
    scene: String,
    svg: String,
    png: String,
}

fn hash(bytes: &[u8]) -> String {
    blake3::hash(bytes).to_hex().to_string()
}

fn file_hash(path: &Path) -> io::Result<String> {
    let mut hasher = blake3::Hasher::new();
    hasher.update_reader(fs::File::open(path)?)?;
    Ok(hasher.finalize().to_hex().to_string())
}

impl Entry {
    fn matches(&self, stem: &Path, json: &str) -> bool {
        // No paths are taken from the manifest. Only use names built from validated SKUs.
        self.scene == json
            && [
                ("json", &self.scene),
                ("svg", &self.svg),
                ("png", &self.png),
            ]
            .into_iter()
            .all(|(ext, want)| file_hash(&stem.with_extension(ext)).is_ok_and(|got| got == *want))
    }
}

#[derive(Deserialize, Serialize, PartialEq)]
struct Index {
    renderer: String,
    designs: BTreeMap<String, Entry>,
}

fn read_index(path: &Path, renderer: &str) -> Option<Index> {
    // An inaccessible executable or missing/damaged index just costs a full render.
    if renderer.is_empty() || fs::metadata(path).ok()?.len() > 4 * 1024 * 1024 {
        return None;
    }
    let index: Index = serde_json::from_slice(&fs::read(path).ok()?).ok()?;
    (index.renderer == renderer).then_some(index)
}

struct Design {
    id: String,
    scene: Vec<u8>,
    svg: String,
    tree: usvg::Tree,
}

impl Design {
    fn save(&self, out: &Path) -> Result<Entry> {
        let stem = out.join(&self.id);
        let bitmap = png(&self.tree)?;
        let entry = Entry {
            scene: hash(&self.scene),
            svg: hash(self.svg.as_bytes()),
            png: hash(&bitmap),
        };
        // Repair just the affected files, including when upgrading an older output directory.
        for (ext, data) in [
            ("png", bitmap.as_slice()),
            ("svg", self.svg.as_bytes()),
            ("json", self.scene.as_slice()),
        ] {
            let path = stem.with_extension(ext);
            if !fs::read(&path).is_ok_and(|old| old == data) {
                replace(&path, data)?;
            }
        }
        Ok(entry)
    }
}

fn parallelism() -> Result<usize> {
    let cpus = thread::available_parallelism()
        .map(usize::from)
        .unwrap_or(1);
    let requested = match env::var("LUKIS_RENDER_THREADS") {
        Ok(raw) => raw
            .parse::<usize>()
            .ok()
            .filter(|n| (1..=MAX_JOBS).contains(n))
            .ok_or("LUKIS_RENDER_THREADS must be an integer from 1 to 4")?,
        Err(env::VarError::NotPresent) => MAX_JOBS,
        Err(_) => return Err("Invalid LUKIS_RENDER_THREADS".into()),
    };
    Ok(requested.min(cpus))
}

fn save_all(out: &Path, work: &[Design], index: &mut Index, limit: usize) -> Result<()> {
    if work.is_empty() {
        return Ok(());
    }
    // Each contiguous chunk contains a mix of square, portrait and story renders.
    // One bitmap at a time per worker. Publish the index only after all workers join.
    thread::scope(|scope| -> Result<()> {
        let mut jobs = Vec::new();
        for chunk in work.chunks(work.len().div_ceil(limit)) {
            jobs.push(thread::Builder::new().spawn_scoped(scope, move || {
                chunk
                    .iter()
                    .map(|d| {
                        d.save(out)
                            .map(|entry| (d.id.clone(), entry))
                            .map_err(|err| format!("{}: {err}", d.id))
                    })
                    .collect::<std::result::Result<Vec<_>, String>>()
            })?);
        }
        for job in jobs {
            index
                .designs
                .extend(job.join().map_err(|_| "PNG worker failed")??);
        }
        Ok(())
    })
}

pub(crate) fn batch(input: &Path, out: &Path) -> Result<()> {
    let rows = load_csv(&fs::read_to_string(input)?)?;
    let limit = parallelism()?;
    let path = out.join(INDEX);
    check_file(&path)?;
    // The binary contains the fonts, layout and codec. A new build invalidates old entries.
    let renderer = env::current_exe()
        .and_then(|p| file_hash(&p))
        .unwrap_or_default();
    let previous = read_index(&path, &renderer);
    let mut next = Index {
        renderer,
        designs: BTreeMap::new(),
    };
    let mut work = Vec::new();

    // load_csv validates every SKU and rejects duplicates before any files are accessed.
    // Finish validation of all dirty variants before the first write.
    for product in &rows {
        let sku = &product.sku;
        for lang in ["en", "ms"] {
            for (format, height) in [("square", 1080), ("portrait", 1350), ("story", 1920)] {
                let id = format!("{sku}-{lang}-{format}");
                let stem = out.join(&id);
                for ext in ["json", "svg", "png"] {
                    check_file(&stem.with_extension(ext))?;
                }
                let scene = make_scene(product, lang, format);
                let json = serde_json::to_vec_pretty(&scene)?;
                if let Some(entry) = previous.as_ref().and_then(|p| p.designs.get(&id)) {
                    if entry.matches(&stem, &hash(&json)) {
                        next.designs.insert(id, entry.clone());
                        continue;
                    }
                }
                let svg = render(&scene).map_err(|e| format!("{id}: {e}"))?;
                if svg.contains(r#"data-overflow="true""#) {
                    return Err(format!("{id}: check text bounds before export").into());
                }
                let tree = parse_svg(&svg).map_err(|e| format!("{id}: {e}"))?;
                let size = tree.size().to_int_size();
                if (size.width(), size.height()) != (1080, height) {
                    return Err(format!("{id}: expected 1080 by {height} pixels").into());
                }
                work.push(Design {
                    id,
                    scene: json,
                    svg,
                    tree,
                });
            }
        }
    }
    fs::create_dir_all(out)?;
    save_all(out, &work, &mut next, limit)?;
    if !next.renderer.is_empty() && previous.as_ref() != Some(&next) {
        replace(&path, &serde_json::to_vec(&next)?)?;
    }
    let total = rows.len() * 6;
    println!(
        "{} products, {} designs, {} rendered, {} unchanged in {}",
        rows.len(),
        total,
        work.len(),
        total - work.len(),
        out.display()
    );
    Ok(())
}
