# Connect AI in the Lukis editor

## Invite a chat

On the online homepage go to **Connect AI → Invite via prompt**, pick **Codex** or **Claude Code**, then select **Copy prompt**. The same tab opens the editor. Send the prompt in a new chat that can use curl and reach the site. Compare the six digits the chat shows with those in Lukis. Choose **Approve chat** only if they match. A client label tells you which invitation you chose. The number confirms which chat received it.

A new guest can suggest designs. Existing artwork stays private by default. **Also share the current page** gives that chat access to visible text, layers and previews of the selected design. Each guest has a separate grant. If you want to share a page after joining, open the chat count in the toolbar, select **Share current page** for that guest and check the page name. After changes, share the updated page again to continue working on it.

The welcome sticker folds into the guest’s name in the corner. Use **−** or Escape to minimise it sooner. Select the name to reopen it or check a proposal. Minimising keeps the chat connected.

When a guest signals work on a shared page, a blue glow for Codex or an orange glow for Claude follows that artboard. For a new design, the guest shows **Drawing** until the draft arrives. Only the draft being drawn lights up during review. These effects stay out of exports. A work signal expires after 90 seconds unless renewed.

When the coloured cursor arrives, try this in your chat.

> Create three different portrait posters for Kedai Pagi. Use a coffee illustration and RM 6.90 on each. Show me a cream, green and pink direction.

The review animates the submitted layers. **Add to canvas** keeps the group editable. One undo removes the group. **Discard** leaves the project unchanged. To finish a review later, close the dialog and select **Review AI** in the toolbar. New designs support editable text, shapes, built-in illustrations and café presets. Use a custom layout for exact menu items and prices.

Choose the chat count to invite a second assistant or disconnect one. The two guests can each leave a proposal waiting. A new invitation lasts five minutes and can be claimed once. Access stops after 30 minutes, when you disconnect, or when the editor tab closes or reloads. Keep your chat's temporary cookie file private. A new chat needs its own invitation. Never send an MCP pairing code to a chat.

For local development both the editor and chat must be able to reach the same loopback server. Requests use a temporary cookie tied to one invitation path. Only the live editor can approve a matching request, render a preview or add a draft. The invitation address cannot authorize a change. Sessions do not install or change client settings.

## Connect with MCP

Copy the server URL from the homepage into your MCP client. Choose **Pair in editor** (**Pair** on smaller screens) to open the online editor in a new tab. Copying the URL alone shares nothing.

You can also go to [Connect AI](https://lukis.io/editor#connect) or click the link icon beside Export. Select a design and an assistant. Choose **This page** for page colours, layer position and unlinked text. For a product, choose **All 6 versions** to include price, product name and call to action. Prices affect six designs. Names and calls to action affect three sizes of the selected language. Only the active page supplies layer details and preview images.

Select **Get pairing code** and keep the editor tab open. Set up one client below. Complete the approval page on the same Lukis site within five minutes. Enter the code only on that page. Never send it to the assistant. This proves access to the open tab without a permanent Lukis account. It grants the selected client up to 30 minutes to request previews and suggest changes.

## Choose a client

- **Codex desktop** — Settings → MCP servers → Add server. Choose Streamable HTTP, paste `https://lukis.io/mcp`, save, restart the connection if prompted and select Authenticate.
- **Claude web** — In [Connectors](https://claude.ai/customize/connectors), add a custom connector with `https://lukis.io/mcp`. Choose OAuth and Automatic registration (DCR). Connect. An administrator may need to enable this feature for a managed workspace.
- **Codex CLI** — Run `codex mcp add lukis-web --url https://lukis.io/mcp`. For an existing entry or if the browser did not open, run `codex mcp login lukis-web`.
- **Claude Code** — Run `claude mcp add --transport http lukis-web https://lukis.io/mcp` and then `claude mcp login lukis-web`.

Use the normal sign-in for your AI client. Lukis does not request your AI password, subscription credentials or API key. Your assistant's usage limits still apply. The saved local MCP server can continue running under a different name.

## AI Studio over HTTP MCP

Use the editor and MCP endpoint from the same build. For the private development server, open [Connect AI on this computer](http://127.0.0.1:18397/editor#connect) and select **Codex**, **Claude Code** or **Other MCP**. A desktop client on this computer must be able to reach the loopback address. A cloud connector needs its own reachable HTTPS deployment. This guide does not assume the public website is running this build.

Choose **This page** to create new designs or edit the visible page. Choose **All 6 versions** on a product to draft the other formats. Two optional permissions start off. **Share Brand Kit** discloses styles, their names and any saved text variables. **Allow local drafts for all products** allows the editor to apply one layout to the catalogue. Only the selected product is shared. The batch response reports counts and keeps the other products and their images in the editor.

Select **Get pairing code**. Add the server in your client, using one of these commands or its MCP settings.

```sh
codex mcp add lukis-studio --url http://127.0.0.1:18397/mcp
# Or in Claude Code
claude mcp add --transport http lukis-studio http://127.0.0.1:18397/mcp
```

Authenticate from the client. See the [Codex MCP guide](https://developers.openai.com/codex/mcp/) and the [Claude Code MCP guide](https://code.claude.com/docs/en/mcp) for client options. Enter the code only in the Lukis authorization page. Leave the editor open. Try this prompt.

> Use Lukis to make three Kopi Pagi posters. Include RM 6.90 and Order now. Keep the illustration from the first and use the type from the third. Check the result and send it to Lukis for my review.

Start with `lukis_get_selection`. Include its revision for drafting. Each new draft supersedes the previous preview. Use its `preview_id` and a direction `index` starting at 1. Once satisfied, call `lukis_propose` and wait for the designer to review it. Use `lukis_status` to check the decision. If the canvas changed, request a fresh share.

| Task | Tools |
| --- | --- |
| Find local artwork and shared brand styles | `lukis_search_assets`, `lukis_get_brand_kit` |
| Create directions from a brief or combine them with `keep` and `type_from` | `lukis_create_design`, `lukis_compare_designs` |
| Revise layers, build a component or align a row | `lukis_edit_layers`, `lukis_create_component`, `lukis_auto_layout` |
| See the rendered result and check readability, placement and text fit | `lukis_render_preview`, `lukis_critique_design` |
| Adapt a direction to other sizes or fill the campaign from the local catalogue | `lukis_generate_variants`, `lukis_batch_create` |
| Propose settings for the designer to open in Export | `lukis_export_package` |

The automatic checks are heuristics. They can miss issues, especially text over photos. Review the artwork before exporting. A campaign creates editable copies and preserves the originals. For large image-heavy campaigns, try one product first. The editor enforces project size and board limits.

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
4. `lukis_status` reports the review state and whether the current share is still usable. The assistant cannot apply edits, access the filesystem or download an export. A proposal for export settings opens the local dialog only after approval.

The Worker uses public OAuth clients with dynamically registered, restricted return addresses, one-time authorization codes, S256 PKCE, a single MCP resource and short-lived bearer access. One hibernating WebSocket links each temporary Durable Object to the issuing editor. The server keeps authorization metadata on the socket and forwards requests to the open tab. The browser validates scope and revision again before applying. There is no project database or refresh token. An expired session cannot be resumed.

## Local development

Build the editor from source, then run `python3 site/build.py` and `python3 site/publish.py` in the Git checkout. The public source ZIP includes the Worker code and client tests. If testing an extracted ZIP, use the source-archive build option in the README, place the generated editor at `dist/public/editor.html` and omit the publishing script.

Use Node 22+, Wrangler 4 and Playwright with Chromium. Run the helper below. It uses a temporary configuration with no production routes and isolated simulator state. Set LUKIS_WRANGLER to the installed executable if needed. Use the same loopback origin for the editor and OAuth server. These checks use only the fictional café sample.

```sh
node tools/serve-studio.mjs 18397
# In a second terminal
export LUKIS_TEST_ORIGIN=http://127.0.0.1:18397
node --test tests/ai-auth.mjs tests/ai-invite.mjs
node tests/ai-create.cjs
node tests/invite-home.cjs
node tests/invite-web.cjs
node tests/activity.cjs
node tests/guest-hello.cjs
node tests/ai-design.cjs
node tests/directions.cjs
node tests/gallery.cjs
node tests/ai-proof.cjs
node tests/ai-web.cjs
# Requires the native release binary and the offline editor
node tests/ai-benchmark.cjs
```

The web test emulates clients and intercepts authorization redirects. It makes no model request. Keep test profiles and transient credentials outside source control.
