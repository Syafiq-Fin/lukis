"""Assemble the public site from the built editor and real poster previews."""
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
OUT = ROOT / "dist"
PUBLIC = OUT / "public"
SOURCE = "Lukis-0.4-source.zip"
EDITOR = "Lukis-0.4.html"
# Keep working notes, QA captures, git history and deployment metadata out of downloads.
sources = ["Cargo.toml", "Cargo.lock", "LICENSE", "build.py", "fixtures/products.csv",
           "tools/icons.py", "docs/MCP.md", "docs/studio.md", "docs/review.md",
           "fixtures/Campaign-review.lukis-history", "tests/versions.cjs", "tests/review.cjs",
           "tests/inspect.cjs", "tests/studio-tools.cjs", "tests/production.cjs",
           "tests/check-production.py", "site/build.py", "site/site.js", "site/page.css", "site/motion.js",
           "site/index.html", "site/render.cjs", "site/publish.py", "site/edge.mjs",
           "tests/mcp-sdk.cjs", "tests/mcp.py", "tests/assets.cjs", "tests/uploads.cjs",
           "tests/check-assets.py", "tests/export-render.cjs", "src", "assets", "fonts", "web"]
readme = """# Lukis 0.4

Lukis is an offline design editor built with Rust, WebAssembly and SVG.
This source snapshot includes Design Git, automatic inspection, editable
batch previews, client forms and production tools. Build the editor below
or open the accompanying offline HTML. See [Design Git and inspection](docs/studio.md)
for the sample history and testing steps. Save a .lukis project for your
current work and export history separately for saved versions and branches.

Select Upload to add multiple PNG, JPG, WebP or static SVG files. Convert SVG
text to outlines and remove embedded images first. Select layers to edit SVG
colours or ungroup vector parts. Export one file per layer in PNG, SVG, JPG,
WebP, flattened PDF or editable JSON. Multiple outputs download together as
a ZIP. Try {n}-{name} for numbered files.

## Build

Use a current stable Rust toolchain, Python 3.10 or later and the project root.

```sh
rustup target add wasm32-unknown-unknown
cargo build --release --locked
python3 build.py
cargo test --release --locked
```

Open dist/Lukis.html. See [docs/MCP.md](docs/MCP.md) for Claude Code and Codex.
MCP works with saved files in a dedicated directory. Client settings determine
which information is sent to the model provider.

For the landing page, install Node.js 22+ and Pillow with WebP support.
Run the following from a Git checkout. If you extracted the source ZIP,
keep the archive one directory above the folder and substitute its filename in
`--source-archive ../Lukis-0.4-source.zip` to the build command.

```sh
python3 -m pip install "Pillow>=10"
python3 site/build.py
```

Open dist/index.html. The studio, CLI, original templates and illustrations
use AGPL-3.0-only. See LICENSE, fonts/*-OFL.txt, assets/Phosphor-LICENSE.txt
and assets/photos/CREDITS.md for licences and attribution. The café sample is fictional.
"""

def main():
    # Use the same explicit public target as the Worker. Never inherit a developer's LUKIS_GITHUB.
    settings = Path('wrangler.jsonc')
    config = json.loads(settings.read_text()) if settings.is_file() else {}
    slug = config.get('vars', {}).get('LUKIS_PUBLIC_REPO', '')
    repo = 'https://github.com/' + slug if slug else ''
    PUBLIC.mkdir(exist_ok=True)
    allowed = {"index.html", "editor.html", "404.html", "robots.txt", SOURCE, "_headers"}
    extra = {p.name for p in PUBLIC.iterdir()} - allowed
    if extra or any(p.is_symlink() for p in PUBLIC.iterdir()):
        raise SystemExit("Use a clean dist/public directory")
    files = subprocess.check_output(["git", "ls-files", "-z", "--", *sources]).decode().split("\0")
    with TemporaryDirectory() as tmp:
        archive = Path(tmp) / SOURCE
        with ZipFile(archive, "w", compression=ZIP_DEFLATED) as output:
            for name in sorted(filter(bool,files)):
                path = Path(name)
                if not path.is_file() or path.is_symlink():
                    raise SystemExit(f"Unexpected source path {name}")
                output.write(path, "lukis/" + name)
            output.writestr("lukis/README.md",readme)
        # Run in isolation to keep the private offline package intact.
        scratch = Path(tmp)/"out"
        scratch.mkdir()
        (scratch/"Lukis.html").write_bytes((OUT/"Lukis.html").read_bytes())
        if (OUT/"site-previews.json").exists():
            (scratch/"site-previews.json").write_bytes((OUT/"site-previews.json").read_bytes())
        subprocess.run([sys.executable, "site/build.py", "--source-archive", str(archive),
                        "--reuse-previews", "--output", str(scratch)], check=True,
                       env={**os.environ, "LUKIS_GITHUB": repo})
        page = (scratch/"index.html").read_text()
        (PUBLIC/SOURCE).write_bytes(archive.read_bytes())
    page = page.replace('download href="' + EDITOR + '"', 'download="' + EDITOR + '" href="/editor"')
    page = page.replace('href="'+EDITOR,'href="/editor').replace("'"+EDITOR+"'", "'/editor'")
    page = page.replace('</title>', '</title><link rel="canonical" href="https://lukis.io/">',1)
    if repo:
        page = page.replace('id="github-star"', 'id="github-star" data-live', 1)
        page = page.replace("default-src 'none';", "default-src 'none'; connect-src 'self';", 1)
    check = page.replace('href="' + repo + '"','') if repo else page
    assert 'href="https://github.com/' not in check and "Lukis-0.4.html#" not in page
    (PUBLIC/"index.html").write_text(page)
    (PUBLIC/"editor.html").write_bytes((OUT/"Lukis.html").read_bytes())
    (PUBLIC/"404.html").write_text('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page missing · Lukis</title><body style="font:18px system-ui;padding:10vw;color:#201b29;background:#fdfcf8"><h1>Page not found</h1><a href="/">Lukis home</a> · <a href="/editor">Open editor</a></body></html>')
    (PUBLIC/"robots.txt").write_text("User-agent: *\nAllow: /\n")
    (PUBLIC/"_headers").write_text("""/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Cache-Control: public, max-age=0, must-revalidate, no-transform
/editor
  X-Robots-Tag: noindex
/Lukis-0.4-source.zip
  Content-Disposition: attachment; filename="Lukis-0.4-source.zip"
""")
    print("Public files", sorted(p.name for p in PUBLIC.iterdir()))

if __name__ == "__main__":
    main()
