# Self-hosted copy of Lukis

This repository is a copy of [Lukis](https://github.com/enonforetsam/lukis-community)
0.4.0 (AGPL-3.0-only), built from source and served with GitHub Pages from the
`gh-pages` branch. The full source is on `main`.

## Changes from the original (16 December 2026)

- `web/cutout.js`: the background-removal worker loads from
  `cutout-v1/worker.js` (relative) instead of `/cutout-v1/worker.js`, so it works
  when the site lives under a sub-path such as `/lukis/`.
- Added `.github/workflows/cutout-model.yml`, which downloads the MagicTouch model,
  checks its SHA-256 and adds it to `gh-pages`.

## What's on the site (gh-pages)

- `index.html` — the full editor (`python3 build.py` output, `dist/Lukis.html`)
- `Lukis-Starter.html` — the smaller editor with 358 built-in elements
- `cutout-v1/` — MediaPipe Tasks Vision 1.4.0 (Apache 2.0, from npm, hashes checked
  against `tools/cutout.py`) and the model parts added by the workflow
- `LICENSE.txt` — the AGPL licence

Live AI pairing (Connect AI, Invite via prompt, Open canvas) needs Lukis's own
server and does not work on a static GitHub Pages copy. Everything else runs in
the browser.

## Rebuild

```sh
rustup target add wasm32-unknown-unknown
cargo build --release --locked
python3 build.py
cargo test --release --locked
```

Then copy `dist/Lukis.html` to `index.html` and `dist/Lukis-Starter.html` on the
`gh-pages` branch.
