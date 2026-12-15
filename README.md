# Lukis 0.4

Lukis is an offline design editor built with Rust, WebAssembly and SVG. Open
https://lukis.io/editor for the editor or build your own copy. The editor runs
in a modern browser with no account. Save a portable .lukis file to move work
between devices.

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
keep it one directory above the folder and append
`--source-archive ../Lukis-0.4-source.zip` to the build command.

```sh
python3 -m pip install "Pillow>=10"
python3 site/build.py
```

Open dist/index.html. The studio, CLI, original templates and illustrations
use AGPL-3.0-only. See LICENSE, fonts/*-OFL.txt, assets/Phosphor-LICENSE.txt
and assets/photos/CREDITS.md for licences and attribution. The café sample is fictional.
