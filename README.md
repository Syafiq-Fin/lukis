# Lukis 0.4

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
