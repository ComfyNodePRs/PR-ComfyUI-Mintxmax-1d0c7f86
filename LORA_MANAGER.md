# Mintxmax LoRA Manager

This pack adds MintxmaxLoRAManager and preserves the five existing Mintxmax node IDs. No extra Python packages are required for the target ComfyUI 0.46.0 environment. The LoRA weights, covers and models are separate.

## Quick start

Back up the original Mintxmax directory outside custom_nodes. Extract the ZIP directly into ComfyUI/custom_nodes and restart ComfyUI. Hard refresh the page. Add Mintxmax LoRA Manager, route MODEL through it before sampling and choose Add LoRA or Presets. An empty stack passes inputs through unchanged.

The supplied workflow copy replaces only node 42. It expects the other custom nodes already used by the original graph. The built-in Qwen 2.1 preset and the converted node both use the following order and linked strengths.

| File in models/loras | MODEL | CLIP | Enabled |
|---|---:|---:|---|
| Qwen21-NSW%20Qwen%20by%20TheseAlpacas%20V2.safetensors | 0.40 | 0.40 | Yes |
| lenovo_qwen21.safetensors | 0.60 | 0.60 | Yes |

Paths are relative to the LoRA library. Spaces and percent-encoded spaces resolve when unambiguous. If files have been renamed or moved into folders, remove the missing entries, add the correct files, set their strengths and save a new preset. An enabled missing file stops execution to avoid silently generating with a different combination.

## Controls

- Library offers grid and list views, search, favourites, stack membership and a family filter. The filter uses filename hints and metadata already inspected. For a local cover, place a matching .preview.png, .png, .jpg, .jpeg or .webp beside the weights using the same stem. Refresh after changing files.
- Stack applies enabled adapters top to bottom. Drag the dotted handle or click the arrows. Change individual switches or use Enable all and Disable all. Sliders cover -2 to 2. Number fields allow -100 to 100. New rows start at 1.00. Reset returns to the saved preset strength or the starting value. Disable Link strengths to adjust or reset one side independently.
- The CLIP path is optional. CLIP strengths are ignored without an input. Connect a text encoder through this node if you want to apply its text-encoder patches. An enabled row with zero effective strengths is skipped.
- Presets save the current order, settings, strengths, switches and custom triggers in this browser on this site. Favourites are local too. The active stack is saved in workflow JSON. Back up workflows before moving to a different Vast.ai instance or hostname.
- Cache options are Off, Last file (default) and Active stack. The last option can use substantial system RAM. These settings control per-node weight caching. ComfyUI also has its own execution cache.

## Prompt routing

To insert words, connect a STRING prompt source to prompt and the manager's prompt output to the downstream text encoding node. Leave the original MODEL-only path as supplied if no prompt modification is wanted. The triggers output contains only the active words. Settings allow insertion before or after the input, choice of separator and disabling insertion.

Expand Trigger words for each adapter. Local words reads embedded fields and adjacent files such as example.civitai.info with trainedWords, example.json or example.txt. Disable Local words for manual words only. Disable Triggers to exclude a row. Words are split on commas or line breaks. Duplicate trigger entries are removed ignoring case. The original training tag frequency list is not automatically inserted.

## Compatibility and privacy

Family hints are estimates. The manager checks upstream model names, local adapter metadata and filenames. A mismatch warning is advisory. During execution it checks for newly added patches when ComfyUI exposes compatible patch lists. This cannot prove every tensor matches, detect all partial failures or guarantee visual quality.

Civitai is optional and off by default. Enable manual lookup in Settings, open Trigger words and confirm each lookup. The server sends the selected file's SHA-256 hash to Civitai's public lookup API. It does not upload weights or a prompt. Imported words become editable custom text. No API key is needed or saved. Private or restricted results may not be available. Use local metadata for offline operation. Use an access-controlled ComfyUI server. The lookup confirmation is a UI control, not server authentication.

Tested with simulated DOM controls, local HTTP endpoints, synthetic safetensors headers and the ComfyUI 0.46.0 LoRA application function with mocked tensor loading and patchers. Real GPU inference, browser rendering, live Civitai and a complete workflow run were not tested.

Technical reference: https://github.com/pixaroma/ComfyUI-Pixaroma (MIT, copyright 2026 pixaroma). See NOTICE.txt. The manager uses its own interface and state format.
