# Self-hosted copy of Lukis

This repository is a copy of [Lukis](https://github.com/enonforetsam/lukis-community)
0.4.0 (AGPL-3.0-only), built from source and served with GitHub Pages. The built site
(`index.html`, `Lukis-Starter.html`, `cutout-v1/`, `.nojekyll`) sits at the root of
`main` next to the full source, and a copy is also on the `gh-pages` branch, so
Pages works from either branch.

## Changes from the original (16 December 2026)

- `web/cutout.js`: the background-removal worker loads from
  `cutout-v1/worker.js` (relative) instead of `/cutout-v1/worker.js`, so it works
  when the site lives under a sub-path such as `/lukis/`.
- Added a **Sunset** editor theme and made it the default (`web/themes.css`,
  `web/themes.js`, `web/index.html`, `web/shell.css`, `tests/themes.cjs`):
  burnt orange `#e76f51`, coral `#f4a261`, warm sand `#e9c46a` and deep teal
  `#264653`, with DejaVu Sans for the interface and DejaVu Serif Bold for
  headings. The fonts are subset to Latin characters (`fonts/DejaVu*.ttf`,
  licence in `fonts/DejaVu-LICENSE.txt`) and embedded by `build.py`. The other
  nine themes are still in the Themes picker.
- Added `.github/workflows/cutout-model.yml`, which downloads the MagicTouch model,
  checks its SHA-256 and adds it to `gh-pages`.

## What's on the site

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

Then copy `dist/Lukis.html` to `index.html` and `dist/Lukis-Starter.html` to the
root of `main` (and `gh-pages` if you serve from there).
