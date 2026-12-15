//! Native command line. The browser links the same scene library without the PNG writer.

#[cfg(target_arch = "wasm32")]
fn main() {}

#[cfg(not(target_arch = "wasm32"))]
fn main() {
    if let Err(error) = cli::run() {
        eprintln!("lukis: {error}");
        std::process::exit(1);
    }
}

#[cfg(not(target_arch = "wasm32"))]
mod mcp;

#[cfg(not(target_arch = "wasm32"))]
mod cli {
    use lukis::{render, Scene};
    use resvg::{tiny_skia, usvg};
    use std::{
        env, fs,
        io::{self, Write},
        path::Path,
    };

    use crate::batch::batch;
    type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;
    const USAGE: &str = "Usage:
  lukis mcp --workspace <directory>
  lukis batch <products.csv> <output-directory>
  lukis render <scene.json> <output.png|output.svg>

Batch generates English and Malay square, portrait and story designs.
Keep custom edits in a separate file. Batch owns its generated files and .lukis-cache-v1.
Set LUKIS_RENDER_THREADS to 1–4 to limit concurrent PNG encoders.";

    pub fn run() -> Result<()> {
        let args: Vec<_> = env::args_os().skip(1).collect();
        match args.as_slice() {
            [cmd, flag, dir] if cmd == "mcp" && flag == "--workspace" => {
                crate::mcp::serve(Path::new(dir))
            }
            [cmd, input, out] if cmd == "batch" => batch(Path::new(input), Path::new(out)),
            [cmd, input, out] if cmd == "render" => single(Path::new(input), Path::new(out)),
            [cmd] if cmd == "--help" || cmd == "-h" => {
                println!("{USAGE}");
                Ok(())
            }
            _ => Err(USAGE.into()),
        }
    }

    pub(super) fn parse_svg(svg: &str) -> Result<usvg::Tree> {
        let mut options = usvg::Options::default();
        // Accept embedded assets only, even when a hand-written scene is supplied.
        options.image_href_resolver.resolve_string = Box::new(|_, _| None);
        let tree = usvg::Tree::from_str(svg, &options)?;
        let size = tree.size().to_int_size();
        if size.width() > 8192
            || size.height() > 8192
            || u64::from(size.width()) * u64::from(size.height()) > 32_000_000
        {
            return Err("Image exceeds the 8192 px per side or 32 megapixel limit".into());
        }
        Ok(tree)
    }

    pub(super) fn png(tree: &usvg::Tree) -> Result<Vec<u8>> {
        let size = tree.size().to_int_size();
        let mut bitmap = tiny_skia::Pixmap::new(size.width(), size.height())
            .ok_or("Cannot allocate the image buffer")?;
        resvg::render(tree, tiny_skia::Transform::identity(), &mut bitmap.as_mut());
        Ok(bitmap.encode_png()?)
    }

    fn single(input: &Path, out: &Path) -> Result<()> {
        let scene: Scene = serde_json::from_slice(&fs::read(input)?)?;
        let svg = render(&scene)?;
        if svg.contains(r#"data-overflow="true""#) {
            return Err("Check text bounds before export".into());
        }
        let tree = parse_svg(&svg)?;
        let bytes = match out.extension().and_then(|x| x.to_str()) {
            Some("svg") => svg.into_bytes(),
            Some("png") => png(&tree)?,
            _ => return Err("Output filename must end in .svg or .png".into()),
        };
        check_file(out)?;
        if let Some(dir) = out.parent().filter(|p| !p.as_os_str().is_empty()) {
            fs::create_dir_all(dir)?;
        }
        replace(out, &bytes)?;
        println!("Saved {}", out.display());
        Ok(())
    }

    // Generated files may already exist, but must never point outside the export folder.
    pub(super) fn check_file(path: &Path) -> Result<()> {
        match fs::symlink_metadata(path) {
            Ok(meta) if meta.is_file() => Ok(()),
            Ok(_) => Err(format!("Expected a regular file at {}", path.display()).into()),
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(e.into()),
        }
    }

    // A failed or interrupted write must not leave a truncated final file.
    pub(super) fn replace(path: &Path, bytes: &[u8]) -> Result<()> {
        let tmp = path.with_extension(format!("lukis-{}.tmp", std::process::id()));
        let mut file = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&tmp)?;
        let result = file.write_all(bytes).and_then(|_| {
            drop(file);
            fs::rename(&tmp, path)
        });
        if result.is_err() {
            let _ = fs::remove_file(&tmp);
        }
        result?;
        Ok(())
    }
}

#[cfg(not(target_arch = "wasm32"))]
mod batch;
