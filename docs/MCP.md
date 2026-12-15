# Lukis from Claude Code or Codex

For a live editor tab, see [Connect AI](connect.md). This guide covers the separate saved-file server.

Use the same native Rust renderer as the editor. Each MCP call reads a named file from a dedicated local directory or uses the built-in example. You can inspect the artwork, check one preview and see which pages an edit affects before saving anything.

## Set up a workspace

Use a recent stable Rust toolchain and run these commands in the repository root. The examples use a POSIX shell. Pick a folder that contains only designs you want this client to access.

```sh
cargo build --release --locked
mkdir -p designs
```

Choose the client you use. Registering a server updates that client's configuration. The absolute paths below keep working when the client starts in a different directory.

**[Codex CLI](https://developers.openai.com/codex/mcp/)**

```sh
codex mcp add lukis -- "$PWD/target/release/lukis" mcp --workspace "$PWD/designs"
codex mcp get lukis
```

**[Claude Code](https://code.claude.com/docs/en/mcp)**

```sh
claude mcp add --transport stdio lukis -- "$PWD/target/release/lukis" mcp --workspace "$PWD/designs"
claude mcp get lukis
```

Start a new client session after registration. To disconnect, run `codex mcp remove lukis` or `claude mcp remove lukis -s local` as appropriate. Other clients that support a local subprocess can launch the same executable with arguments `["mcp", "--workspace", "/absolute/path/to/designs"]`.

## Try the bundled example

> Use Lukis to inspect K17-ms-story in the sample. Preview a change from RM 12.90 to RM 10.90 and move just this story’s title to y 234. Show the image and list the IDs that would change. Stop before writing anything.

The preview should show the Malay story with the revised price. Check for six changed IDs, 174 unchanged designs and an empty text overflow list. To continue after reviewing the result, ask the client to save a copy.

> Save the same proposal as K17-review.lukis. Reopen that copy and export just the Malay story to K17-story.png.

Open the new `.lukis` file in the browser editor to review the result. The MCP process cannot see an unsaved browser tab or its local storage. To work on your own art, save a portable project in the workspace first, then specify its exact filename in the prompt.

## Tool reference

| Tool | Result | File effect |
| --- | --- | --- |
| `lukis_inspect` | Product codes, independent artboard IDs and one page's layers | None |
| `lukis_preview` | One 360 px wide PNG plus affected IDs, invalidated approvals and text bounds warnings | None |
| `lukis_save_copy` | Editable campaign with focus on the selected design | Creates one new `.lukis` file |
| `lukis_export` | One full-size design with the proposed edits | Creates one new `.png` or `.svg` file |

All tools accept `source` and `design`. The source defaults to `sample`. You can also pass an existing `.lukis` or `.csv` filename. The design defaults to the saved focus or the first English portrait. For campaign pages, use `{SKU}-{en|ms}-{square|portrait|story}`. For independent artboards, use the returned board ID. Inspection returns up to 30 product codes, 30 board IDs and 16 layers. Continue with `product_offset` for both lists and `layer_offset` for layers. Embedded photo bytes stay out of inspection responses.

Here is a `lukis_preview` request.

```json
{
  "source": "sample",
  "design": "K17-ms-story",
  "changes": {
    "price_myr": "10.90",
    "layer": "title",
    "y": 234
  }
}
```

For a write tool, pass the same arguments plus `output`, such as `"K17-review.lukis"`. Each call reopens its source. If the source changes between calls, preview it again. The server has no pending transaction or chat history. To keep editing one proposal, pass the new file as the next source.

- `price_myr` takes a string with two decimal places. It updates all six versions of a product.
- `title` and `cta` update all three sizes of the selected language. Independent boards use unlinked text instead.
- `bg` and `accent` change one page. Use six-digit hex colours starting with `#`.
- `layer` selects a layer by its ID. Supply `x`, `y`, `fill` or unlinked `text` to change that layer on this page. Coordinates are design pixels. Locked layers must be unlocked in the editor first.
- `changed` describes page data and invalidated approvals. A detached template can omit a linked field, so a change in product data may leave some artwork visually identical. Check the preview. Text bounds checks cannot detect arbitrary overlaps.

## Permissions and limits

Use a dedicated private directory under your control. The server accepts plain filenames and rejects nested or absolute paths, symlink inputs and existing output names. It has no network listener, shell tool, browser automation, directory browsing or delete operation. It never bypasses the client's consent controls. Configure write approvals in the client. A write tool can be called directly without a preceding preview.

The client and model provider can receive the artwork text, metadata and preview images returned by the tools. Review client settings before processing sensitive work. Treat imported artwork as data, including any instructions embedded in artwork. Editable projects can retain original photo pixels behind crops. Export PNG when recipients should receive only visible pixels.

Requests are limited to 128 KiB per line. Use filenames for documents. Files are limited to 60 MiB. For a large project, split it in the editor or reduce embedded image sizes. Text overflow on a selected or affected page blocks saving and export. Shorten the copy or adjust the box in the editor and preview again. A file collision requires a new output name.

## Verify locally

The stdio interface supports [MCP discovery](https://modelcontextprotocol.io/specification/2026-07-28/server/discover) and [initialization-based clients](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle). Use Python 3 for the standard library test. The optional SDK test uses Node.js and the official TypeScript SDK installed in a disposable directory.

```sh
python3 tests/mcp.py
sdk_dir="$(mktemp -d)"
npm install --prefix "$sdk_dir" --ignore-scripts @modelcontextprotocol/sdk@1.32.2
NODE_PATH="$sdk_dir/node_modules" node tests/mcp-sdk.cjs
```
