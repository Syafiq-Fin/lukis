# Connect AI in the Lukis editor

Go to [Connect AI](https://lukis.io/editor#connect) or click the link icon beside Export. Select a design and an assistant. Choose **This page** for page colours, layer position and unlinked text. For a product, choose **All 6 versions** to include price, product name and call to action. Prices affect six designs. Names and calls to action affect three sizes of the selected language. Only the active page supplies layer details and preview images.

Select **Get pairing code** and keep the editor tab open. Set up one client below. Complete the approval page on the same Lukis site within five minutes. Enter the code only on that page. Never send it to the assistant. This proves access to the open tab without a permanent Lukis account. It grants the selected client up to 30 minutes to request previews and suggest changes.

## Choose a client

- **Codex desktop** — Settings → MCP servers → Add server. Choose Streamable HTTP, paste `https://lukis.io/mcp`, save, restart the connection if prompted and select Authenticate.
- **Claude web** — In [Connectors](https://claude.ai/customize/connectors), add a custom connector with `https://lukis.io/mcp`. Choose OAuth and Automatic registration (DCR). Connect. An administrator may need to enable this feature for a managed workspace.
- **Codex CLI** — Run `codex mcp add lukis-web --url https://lukis.io/mcp`. For an existing entry or if the browser did not open, run `codex mcp login lukis-web`.
- **Claude Code** — Run `claude mcp add --transport http lukis-web https://lukis.io/mcp` and then `claude mcp login lukis-web`.

Use the normal sign-in for your AI client. Lukis does not request your AI password, subscription credentials or API key. Your assistant's usage limits still apply. The saved local MCP server can continue running under a different name.

## Try an edit

> Use Lukis Web to read the shared page. Preview a pale yellow background and send the change to Lukis for review.

In Lukis, select **Review AI → Review changes**. Check the current and proposed art, changed designs and approvals that will clear. Apply or discard. One undo reverses the applied changes. A changed canvas, page or branch means the old preview no longer applies. Reopen Connect AI and share the current version of the same page, or disconnect to share a different design. After expiry or a closed tab, request a new code and reconnect from the assistant.

**Disconnect** ends the live link. Removing the client configuration is optional. The two CLI removal commands are `codex mcp remove lukis-web` and `claude mcp remove lukis-web -s local` for a default Claude Code installation. A downloaded HTML copy works offline and offers a link to the web editor. Save your project to a .lukis file to transfer it. For file-only editing see [local MCP](MCP.md).

## Data and permissions

A client can request the shared page ID, visible layer attributes and text, in-scope linked fields, affected page and approval IDs, and small rendered PNGs. Treat previews as disclosure of the visible artwork. AI providers can retain the data they receive. Do not share sensitive designs without permission. Original files, photos, raw SVG and project history stay in the editor. Other AI tools on your computer may have separate permissions.

The hosted tools form a review workflow.

1. `lukis_get_selection` returns a fresh description and revision. Text in the artwork is untrusted input.
2. `lukis_preview` accepts that revision and a changes object. Use an empty object for a current image. A successful change returns the affected IDs and a temporary preview ID.
3. `lukis_propose` accepts only the latest preview ID. Only one proposal can be pending. The designer approves or discards in Lukis.
4. `lukis_status` reports the review state and whether the current share is still usable. There is no hosted write, filesystem or export tool.

The Worker uses public OAuth clients with dynamically registered, restricted return addresses, one-time authorization codes, S256 PKCE, a single MCP resource and short-lived bearer access. One hibernating WebSocket links each temporary Durable Object to the issuing editor. The server keeps authorization metadata on the socket and forwards requests to the open tab. The browser validates scope and revision again before applying. There is no project database or refresh token. An expired session cannot be resumed.

## Local development

Build the editor from source, then run `python3 site/build.py` and `python3 site/publish.py` in the Git checkout. The public source ZIP includes the Worker code and client tests. If testing an extracted ZIP, use the source-archive build option in the README, place the generated editor at `dist/public/editor.html` and omit the publishing script.

Use Node 22+, Wrangler 4 and Playwright with Chromium. Remove production routes from a disposable copy of wrangler.jsonc in the source root before local testing. Use the localhost origin for the editor and the OAuth server. These checks use only the fictional café sample.

```sh
npx wrangler dev --local --config wrangler.local.jsonc --ip 127.0.0.1 --port 18289
# In a second terminal
node --test tests/ai-auth.mjs
node tests/ai-design.cjs
node tests/ai-web.cjs
```

The web test emulates clients and intercepts authorization redirects. It makes no model request. Keep test profiles and transient credentials outside source control.
