# Review a proposed project

Open your original project in Lukis. Drag a revised `.lukis` file onto the canvas, or choose **Project → Review changes**. Quick actions also finds this command with **MCP**. All previews use the same local renderer as the editor.

A standard project still opens directly through **Open .lukis or scene JSON**. A copy marked by the [MCP server](MCP.md) automatically goes through review, even from the Open command. You can compare a collaborator’s file without any MCP client.

1. Read the counts for changed, added, removed and unchanged designs. Lukis compares the file with the project **currently open in this browser**. If you kept editing while someone else worked, the comparison includes those differences too.
2. Choose a design in the menu or move with the arrow buttons. Compare **Current** and **Incoming**. A removed page only has a current preview. A new page only has an incoming preview.
3. **Save current** downloads a portable backup. Select the specific changes you want and click **Apply selected**. The list shows which designs share a linked field. Use **Clear** to remove the selection. **Cancel** or Escape keeps the current project. **Open project** loads the full incoming project and focuses the chosen design if available. See [Design Git and inspection](studio.md) to compare named versions or accept a client proposal.
4. Undo immediately to restore the previous project. Session Undo is cleared on reload. Design Git versions remain in this browser until its storage is cleared. Save an independent file before switching projects if you may need it later.

## A check with the sample data

Change the K17 price from RM 12.90 to RM 10.90 in a copy of the sample project and move the Malay story title from y = 206 to y = 234. The review should show six changed designs and 174 unchanged. Only the Malay story should report that the title moved. A single-language product name change by itself affects three sizes. Editing a standalone artboard affects that artboard only.

## What the numbers mean

Lukis matches pages by product or artboard ID, language and format. It compares linked fields, effective layer data, approvals, guides and stored artboard positions. Hidden layers, a renamed layer or an approval can change without affecting pixels. Project name, page order and the last CSV import selection are reported separately. Focus alone does not change the counts.

The summary describes selected differences. It is not a record of every field, a proof of authorship or an approval of the design. Lukis computes the counts from both projects and ignores any imported list of claimed changes. Previews show the two selected pages without sending the project to a service.
