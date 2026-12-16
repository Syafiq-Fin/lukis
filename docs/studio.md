# Design Git and inspection

Open the standalone editor in a recent browser. **Design Git** and **Inspect** are in the top bar. On small screens use **Tools**. Save a project file before moving between browsers, offline copies or devices.

## Try a linked edit

Open [Stereo Nights](../fixtures/Stereo-Nights.lukis) from the project menu. In **Tools → Brand Kit → Text**, choose **Venue**, change the text and select **Update links**. The venue changes on all six posters. **Undo** restores them together. Reopen the original project to keep working on your campaign.

- **Select and align.** Shift-click to select several objects. Drag for alignment and equal-gap measurements, or hold Alt / Option to bypass snapping. Ctrl / Cmd-click cycles through overlapping layers. Double-click a group to select one member.
- **Preview type.** Select a headline and press **Aa** in the inspector. Try a font, weight, tracking and line height against your artwork. Apply once or press Esc to cancel. Ctrl / Cmd+K also finds tools, fonts, designs and assets.
- **Resize.** Use **Design → Smart resize**. Choose one or both formats. **Adapt** uses the template's layout where possible. **Fit** centres the composition at a uniform scale. Check the previews, then create editable copies. Copies keep Brand Kit links and detach component and CSV bindings. The original stays intact.
- **Reuse artwork.** Select one or more layers and open **Tools → Components**. Create a source, insert a linked copy on another board, then edit the source. A local style override stays with that copy. Duplicate live catalogue fields first to freeze their current values.
- **Arrange.** Select multiple layers and press **Shift+A** to set row or column direction, gap, padding and alignment. Resizing a frame reflows its neighbours. Auto Layout uses fixed-size boxes with one layout per component. Nested layouts and content-based sizing are outside this version.
- **Keep an identity consistent.** Save colours, type styles, text variables and logos in **Brand Kit**. Link a property explicitly to receive updates. Editing that property locally detaches its link. Locked artwork stays unchanged and inserted logos are independent copies. Save the full `.lukis` project to keep all links and sources.

## Choose colours and dither

- **Tools → Editor themes** changes the workspace immediately. On desktop, **Themes** in the left rail opens the same picker. This browser remembers the choice when storage is available. Project files and exports keep their own colours.
- **Design → Colours → Palettes** previews the current design in six palettes. Deselect any layers first, or search for **Artwork palettes** in Quick actions. Choose **Original** to compare, then **Preview** to return. **Apply palette** changes only this design and clears its approval. One Undo restores the previous colours and approval.
- **Tools → Editor themes → Dithered desk** toggles the texture around the artwork. It starts on and stays local to this browser.
- **Design → Colours → Dither** applies an ordered pixel pattern to the current artboard. Click off any selected layers or search for **Dither** in Quick actions. Choose Colour, Mono or Duotone, set Pixel size and Strength, and use **Original** to compare. Duotone lets you choose the ink and paper colours. **Apply** or **Remove** counts as one edit. The layers stay editable.

Full-design exports include the effect. Individual layer exports keep the original colours. Use the Dither dialog to check the print at a reduced size. At low zoom, small dots on the live canvas can appear uneven. Inspect measures the original flat colours, so check lettering in the finished design.

Palettes change the background, accent and editable layer fills. The editor preserves light and dark layouts and maps repeated paints together. It keeps locked fills, imported photos and SVGs, and any extra decorative colours beyond the first two. A locked illustration also keeps its shared accent. Check the preview for type over photos or custom shapes. **Reset** beside Colours restores the background and accent only.

## Try the campaign review

1. Choose **Design Git → Import history** and open [Campaign-review.lukis-history](../fixtures/Campaign-review.lukis-history). Import adds a separate history. Your draft stays open until you switch.
2. Switch to **Weekend promo · RM 10.90**. The Malay story for K17 has a deliberately clipped product name. **Inspect** highlights the problem. You can fix the frame with **Move inside**, or leave it in place to try a selective restore.
3. Close Inspect. In **Design Git**, compare **Approved · RM 12.90**. On the K17 Malay story check just **Product name** with the change in X from −180 to 51. Click **Apply selected**.
4. Inspect the campaign again. The heading fits and all six variants retain the RM 10.90 price. The other 174 approvals remain in place. Save a new version when you like the result.

## Keep alternatives and review edits

- Give each version a name that explains the decision. Create a branch to try a different direction. Switching branches saves the current draft first. **Compare** highlights changed layers and lists affected designs. You can pick changes across pages, including a deleted layer. A linked price change applies to six variants. Linked names and calls to action change three sizes in one language.
- Use **Compare file** to review another designer's or an agent's project. Check what you want to keep and use **Apply selected**. Unchecked changes stay out. Cancel leaves the draft alone. For a complete replacement, clear your selections and choose **Restore version** for history or **Open project** for an incoming file. Use a full restore for project-wide approval state or page order.
- Save a named version before **Export history**. The archive contains saved versions and branches, including images in past projects. The export budget is 60 MiB of project data. Import accepts up to 64 MiB. Keep this archive private. A normal `.lukis` file carries just the current project.
- Versions live in IndexedDB in this browser. Autosave, preset settings and the current branch pointer depend on local storage. Clearing site data, moving the HTML file or using a different browser can make them unavailable. When two tabs edit the same draft, a stale tab warns you to save a separate project file. Undo is session-only. If the saved draft is unreadable, download its data from the project menu.

## Inspect the work before export

Inspect one design, all six for a product, the campaign, recent import changes or edits since the last checkpoint. The grid previews up to six designs at a time. Edit a text field to preview its effect across variants, or move just the current frame. Filter by warnings and errors. Fix the problem or return to the layer on the canvas, then approve the result. **Export approved** uses the approved designs in the inspected group.

Checks include text overflow, clipping, overlapping text, inconsistent spacing on repeated aligned items, invalid assets and prices that disagree with the product list. Contrast estimates use solid backgrounds. Deliberate overlaps and crops may be flagged. Inspect cannot verify a price against an external catalogue or guarantee readability over photographs. The export dialog also checks whole designs automatically. Review warnings before distributing the results.

## More tools

- **Master layouts** applies changes on request to matching layer IDs from the same template. Review the impact first. Keep local overrides unless you intend to replace them. Use the English and Malay tab for offline glossary suggestions. Unrecognised phrases need manual review.
- **Client editor** creates a standalone HTML form for one product. Choose permitted text, price or photo fields. Map branch and promotion date to existing text where available. Save your designer project **after** issuing the form. Include the Lukis source ZIP when sharing this form. The recipient can export six PNGs and return a `.lukis-changes` file. Review it in the issuing project. Issuing a new form replaces this product’s previous permissions. Stale or disallowed changes are rejected. Anyone with the HTML can inspect the included assets. The file does not verify the sender’s identity.
- **Asset pack studio** measures painted bounds and centres visible artwork in square frames. Choose padding, vector stroke weight and colours, then download SVGs, transparent PNGs, a sprite, React components and a manifest. Stroke overrides apply to stroked paths. Photos keep their colours. Serve the sprite from the same origin as the consuming app.
- **Real-world preview** estimates how a design looks in feeds, stories, compressed messages, notifications, print, low light and on a distant sign. The colour simulations and readability hints are approximations.
- **Export → Presets & editable copies** saves formats, scale, transparency and file naming on this device. A preset keeps the current selection and leaves editing data off. Opt in to include visible layer data in PNG and SVG. Use **Tools → Recover artwork** on the original file. Recovery restores the layers at their original design positions, even for a cropped layer export. It omits hidden layers, prior photo adjustments and version history. Embedded text and photo data can still be read by a recipient. Image processing can strip this data.

## Run the checks

After building the native binary and editor, install Playwright with Chromium and Python with Pillow. From the project root run

~~~sh
node tests/versions.cjs
node tests/review.cjs
node tests/inspect.cjs
node tests/studio-tools.cjs
node tests/production.cjs
python3 tests/check-production.py
~~~
