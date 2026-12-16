# Mintxmax Smart Prompt

Write directly in the node or select Expand for a larger editor. Full screen fills the browser viewport. Done or Escape returns to the node. All three layouts use the same text field. Use A− and A+ to adjust the font from 11 to 34 px.

## Output and wiring

The text output is a STRING. Connect it to the positive prompt on TextEncodeQwenImage21. Optional text_in appends another string with a comma. Connect a LoRA Manager triggers output to triggers and select before or after for insertion. The default off ignores trigger words. With neither addition, the text passes through unchanged. The node does not call a language model.

In the supplied workflow, node 8 starts blank. Its optional triggers input is wired to node 42, with insertion off. The original workflow retains the previous editor's internal draft. Image tags use Qwen Image 2.1's <image1> through <image16> numbering. The picker inserts a text reference at the cursor. It does not attach images. Count active images in input order, skipping bypassed slots.

## Editing

- Copy uses the selection or the entire prompt. Paste inserts at the cursor or replaces the selection. If clipboard access is blocked, use the system shortcut.
- Undo and redo use an 80-edit session history. Clear can be undone. Ctrl or Command with Z undoes, Shift+Z with the same modifier redoes.
- Find (Ctrl or Command with F) searches for literal, case-sensitive text. Next cycles through matches. Replace edits one and All replaces every occurrence.
- Presets are named snapshots. History records the last 30 distinct edited prompts after a two-second pause. In History, turn off saving or clear old entries. Both lists are local to your browser and site. Different Vast.ai hostnames have separate storage. Avoid sensitive material in saved prompts. The active text, font and tokenizer choice travel with workflow JSON.

## Counts

The editor counts Unicode code points, words and text tokens. Auto recognizes direct Qwen Image text encoding connections and CLIPTextEncodeSDXL. For other workflows select the relevant tokenizer manually. Qwen uses ComfyUI's bundled Qwen2Tokenizer vocabulary also used by Qwen3-VL. CLIP-L uses the local SD1 CLIP vocabulary. Counts exclude special tokens, template overhead, images, wired strings and LoRA triggers. They do not represent the full conditioning sequence.

The editor sends the draft to your own ComfyUI server after a typing pause. The counter uses local tokenizer files only, with no model downloads or external API. Missing files show unavailable. The live counter stops above 65,536 characters, without truncating the workflow text.

Technical reference: ComfyUI-Pixaroma prompt node patterns (MIT, see NOTICE.txt). The editor and its workflow state are implemented separately for Mintxmax.
