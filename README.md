# Lukis

[Open the editor](https://lukis.io/editor) · [Explore the studio](https://lukis.io/#studio) · [Download source ZIP](https://lukis.io/Lukis-0.4-source.zip)

Lukis is an open-source design editor for posters, icon packs and bilingual campaigns. Change one price across six English and Malay designs, then move a headline on just one. Editing and export work offline in a browser with WebAssembly. No account required.

## Restore a headline and keep the new price

In the sample campaign, a café dropped its latte price from RM 12.90 to RM 10.90. The headline on its Malay story slipped off the page. Try restoring that layer from the approved version.

1. [Download the sample history](https://lukis.io/Campaign-review.lukis-history) or use [the repository copy](fixtures/Campaign-review.lukis-history).
2. Choose **Design Git → Import history** and open **Weekend promo · RM 10.90**. On phones, find Design Git under **Tools**.
3. In **Design Git**, click **Compare** beside **Approved · RM 12.90**. Select the K17 Malay story.
4. Check only **Product name** with X changing from −180 to 51. Click **Apply selected**.

![Design Git comparing the clipped Malay headline with its approved position](docs/showcase/compare.png)

All six K17 designs keep the promotional price. The other 174 keep their approvals. Choose **Save version** to record the fix or **New branch** to try another layout.

## Choose colours and dither

- **Tools → Editor themes** changes the workspace immediately. On desktop, **Themes** in the left rail opens the same picker. This browser remembers the choice when storage is available. Project files and exports keep their own colours.
- Click a colour swatch to preview a new paint. Drag in the picker, enter a hex or RGB value, or reuse a colour from this page. Choose **Apply** to keep it or **Cancel** to restore the original.
- **Design → Colours → Artwork palettes** previews the current design in six palettes. Deselect any layers first, or search for **Artwork palettes** in Quick actions. Choose **Original** to compare, then **Preview** to return. **Apply palette** changes only this design and clears its approval. One Undo restores the previous colours and approval.
- **Tools → Editor themes → Dithered desk** toggles the texture around the artwork. It starts on and stays local to this browser.
- **Design → Colours → Dither** applies an ordered pixel pattern to the current artboard. Click off any selected layers or search for **Dither** in Quick actions. Choose Colour, Mono or Duotone, set Pixel size and Strength, and use **Original** to compare. Duotone lets you choose the ink and paper colours. **Apply** or **Remove** counts as one edit. The layers stay editable.

Full-design exports include the effect. Individual layer exports keep the original colours. Use the Dither dialog to check the print at a reduced size. At low zoom, small dots on the live canvas can appear uneven. Inspect measures the original flat colours, so check lettering in the finished design.

## Inspect a campaign before export

[Try the layout check](https://lukis.io/#inspect) or open **Inspect** in the editor. Choose **Entire project** or **Since checkpoint**. Compare up to six previews, edit text or positions and choose **Export approved**.

![Inspect showing six campaign previews and a shared price field](docs/showcase/inspect.png)

Lukis flags clipping, text overlap, uneven spacing and invalid assets. It checks prices against your [product list](fixtures/products.csv). Contrast estimates use solid backgrounds. Review text over photos yourself.

### More studio tools

- [Brand a café](https://lukis.io/#campaign). Change the restaurant name, mascot or colours to update a menu, a logo and a takeaway box. Open all three designs in the editor.
- [Try a bilingual campaign](https://lukis.io/#bilingual). Use **Master layouts** to sync matching layers while keeping local overrides. Open **English & Malay** to enter translations or review offline glossary suggestions.
- [Try the client form](https://lukis.io/#client-editor). Open **Client editor** for one product. Pick editable fields, download the HTML and save your designer project. Share the HTML and source ZIP. Review the returned `.lukis-changes` file in that project.
- [Switch between crops](https://lukis.io/#previews). Use **Real-world preview** to simulate story overlays, WhatsApp compression, print or a distant billboard.

## Export SVGs and icon packs

[Preview the icon pack](https://lukis.io/#asset-packs) or [see the export formats](https://lukis.io/#export).

Drop several SVG, PNG, JPG or WebP files onto the canvas. Each becomes a named layer. Select a static SVG to edit colours or **Ungroup** parts. Outline text and expand effects first. Remove embedded images and external dependencies.

![Asset pack studio with icon previews, padding and colour controls](docs/showcase/pack.png)

| Choose | Result |
| --- | --- |
| **Tools → Asset pack studio** | Set size, padding and colours. Download SVGs, transparent PNGs, a sprite, React components and a JSON manifest. |
| **Export → Selected layers** | Choose PNG and SVG together and name files `{n}-{name}`. Ten layers produce 20 files in one ZIP. JPG, WebP, flattened PDF and editable JSON are also available. |
| **Export → Presets & editable copies** | Save settings or embed visible layers in PNG and SVG. Reopen the original file through **Tools → Recover artwork**. Recipients can read embedded data. |

Limits are 2 MiB per SVG upload, 100 layers per design, 60 MiB per project and 300 MB of file data per export batch.

[Download the 50-icon pack](https://lukis.io/Lukis-Reactions-Pack.zip) · [Download one poster in six formats](https://lukis.io/Lukis-exports.zip)

## Back up your work

**Save** downloads the current `.lukis` project. Named versions and branches stay in this browser. Save a version and choose **Design Git → Export history** before changing devices. Projects and history can include original photos behind crops.

[Studio walkthrough and tests](docs/studio.md) · [Review someone else’s project](docs/review.md)

## Build from source

Use stable Rust with Cargo and Python 3.10 or newer. From the project root, run

```sh
rustup target add wasm32-unknown-unknown
cargo build --release --locked
python3 build.py
cargo test --release --locked
```

Open `dist/Lukis.html` in a browser. For older browsers without gzip decompression, build with `python3 build.py --uncompressed-wasm`. Large drafts use IndexedDB in the current browser. Use **Save project** to keep a portable copy.

<details>
<summary>Build the landing page</summary>

Install Node.js 22 or newer and Pillow with WebP support. From a Git checkout, run

```sh
python3 -m pip install "Pillow>=10"
python3 site/build.py
```

For an extracted ZIP, keep the archive one directory above the project root and replace the last command with

```sh
python3 site/build.py --source-archive ../Lukis-0.4-source.zip
```

Open `dist/index.html`.

</details>

## Connect Claude Code or Codex

**Invite a chat.** Choose your assistant on the homepage and select **Copy prompt**. Send it from a chat with terminal and network access. Match the number and approve in Lukis. Try asking for three café posters with different colours. Review the editable drafts, add them to the canvas and undo a group in one step. To invite the other assistant, select the chat count. Existing pages stay private until you explicitly share one. A glow shows which shared page a guest is working on. Minimise the guest sticker to keep the canvas clear.

**Open canvas.** In the [hosted editor](https://lukis.io/editor#connect), share the active page for up to 30 minutes. Choose **All 6 versions** to allow price changes across all six designs and copy edits across three sizes in the selected language. Only the active page supplies layer details and previews. Review proposals before applying them. Keep the tab open and enter the pairing code only on Lukis’s authorisation page. [Connect AI guide](docs/connect.md)

**Saved files.** Follow the [MCP setup guide](docs/MCP.md) to register the CLI with a dedicated folder of saved designs. Start a new client session and try

> Preview a price of RM 10.90 for K17 in the sample. Show the Malay story and list the affected designs. Wait before writing files.

Your client may send text, metadata and preview images to its model provider.

## Licences

Lukis 0.4.0, its CLI, templates and original illustrations use [AGPL-3.0-only](LICENSE). The bundled [fonts](fonts/) use the SIL Open Font License, [Phosphor icons](assets/Phosphor-LICENSE.txt) use MIT and [photographs](assets/photos/CREDITS.md) use CC0. The café sample is fictional.
