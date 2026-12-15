//! A workspace contains only named inputs and new outputs, never paths supplied by a model.
use super::Result;
use std::{
    fs::{self, OpenOptions},
    io::{Read, Write},
    path::{Path, PathBuf},
};

pub const LIMIT: usize = 60 * 1024 * 1024;

pub struct Workspace(PathBuf);

impl Workspace {
    pub fn new(root: &Path) -> Result<Self> {
        let dir = root.canonicalize()?;
        if !dir.is_dir() || dir.parent().is_none() {
            return Err("Choose a dedicated existing directory for --workspace.".into());
        }
        Ok(Self(dir))
    }

    fn child(&self, name: &str, extensions: &[&str]) -> Result<PathBuf> {
        // No directories, drive prefixes, hidden files or alternate data streams.
        if name.len() > 180
            || name.starts_with(['.', ' '])
            || name.contains(['/', '\\', ':'])
            || name.contains(char::is_control)
            || !extensions.iter().any(|ext| name.ends_with(ext))
        {
            return Err(format!(
                "Use a plain filename in the workspace ending in {}.",
                extensions.join(" or ")
            )
            .into());
        }
        Ok(self.0.join(name))
    }

    pub fn read(&self, name: &str) -> Result<Vec<u8>> {
        let path = self.child(name, &[".lukis", ".csv"])?;
        let meta = fs::symlink_metadata(&path)?;
        if !meta.is_file() || meta.len() > LIMIT as u64 {
            return Err(
                "Choose a regular project or CSV file of at most 60 MiB, without symlinks.".into(),
            );
        }
        let f = fs::File::open(&path)?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::MetadataExt;
            let opened = f.metadata()?;
            if opened.ino() != meta.ino() || opened.dev() != meta.dev() || opened.nlink() != 1 {
                return Err("Use an unlinked copy in a private workspace.".into());
            }
        }
        let mut data = Vec::new();
        f.take(LIMIT as u64 + 1).read_to_end(&mut data)?;
        if data.len() > LIMIT {
            return Err("Project too large. Split into smaller projects under 60 MiB.".into());
        }
        Ok(data)
    }

    pub fn save(&self, name: &str, editable: bool, data: &[u8]) -> Result<()> {
        let path = self.child(
            name,
            if editable {
                &[".lukis"]
            } else {
                &[".png", ".svg"]
            },
        )?;
        if data.len() > LIMIT {
            return Err("Output would exceed 60 MiB. Reduce image sizes before saving.".into());
        }
        let mut options = OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        let mut file = options.open(&path).map_err(|e| {
            if e.kind() == std::io::ErrorKind::AlreadyExists {
                "Output exists. Pick a new filename. The existing file is unchanged.".to_string()
            } else {
                e.to_string()
            }
        })?;
        if let Err(e) = file.write_all(data).and_then(|_| file.sync_all()) {
            drop(file);
            let _ = fs::remove_file(path);
            return Err(e.into());
        }
        Ok(())
    }
}
