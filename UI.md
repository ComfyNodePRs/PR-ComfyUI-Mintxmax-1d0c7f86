# Mintxmax interface

The pack applies its theme automatically when a Mintxmax node opens. Pull the update, restart ComfyUI and hard-refresh the browser. Existing workflow files can stay in place. The header and body colours are reapplied on load, including for nodes with a custom colour. User titles stay intact.

## Adding a node

- Keep the Mintxmax ID prefix and Mintxmax category. The extension in js/mintxmax_ui.js handles native canvas headers, collapse targets, widget colours and ports on individual node instances.
- Add a 16-unit line glyph to js/mx/icons.js. The default is the stacked layers glyph.
- In a custom DOM widget, import mxPanel from ./mx/theme.js and call it on the open shadow root after creating the panel. Use a stable layout key such as image_viewer. Keep the existing widget name, input order and serialization flags.
- Use the tokens in js/mx/theme.js. Main content uses 12 px padding, 8 px gaps and short controls at 32 px. Use flex or grid with min-width zero, accessible overflow and a content-specific minimum height. Keep editor text selectable and report errors as text.
- Leave native title height, native widget geometry, link hit areas, resize handles and execution indicators under ComfyUI control. Vue-based renderers may apply different native styling. Inter falls back to the installed system sans-serif.

## Live verification

Open an existing graph and a blank graph. Check every node at narrow, default and wide sizes. Resize rapidly in both axes and zoom the canvas. Check long file names, text selection and paste, dropdowns, slider dragging, image aspect, crop and comparison. Collapse and expand, reconnect inputs, duplicate, undo, bypass, save and reopen. Run a generation and check progress and error feedback. Compare a third-party node before and after the update.
