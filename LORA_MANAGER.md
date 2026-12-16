# Mintxmax LoRA Manager

Connect MODEL. Connect CLIP only if your workflow needs text-encoder patches. The three outputs are MODEL, CLIP and triggers. The triggers output is plain text for your prompt workflow. Empty and disabled stacks pass through the inputs.

- Click **Add LoRA** to search files by name or subfolder in the ComfyUI LoRA library. Click a row's filename to replace it.
- Type a strength or use the arrow buttons in the number field. One value controls MODEL and CLIP together by default. The gear lets you split the two values, change the default and increment, or change cache and trigger settings. Switching back to one strength copies MODEL to CLIP.
- Use the switch at the right to disable one adapter, or **All** to switch the whole stack. Right-click a row to move, duplicate or remove it. Enabled adapters run from top to bottom.
- Click **ⓘ** to select local trigger words or enter custom words separated by commas. Local sources include safetensors metadata, matching .txt, .json and .civitai.info files. Place a matching .preview.png, .png, .jpg, .jpeg or .webp file beside a LoRA for thumbnails.
- Manual Civitai lookup is off by default. Enable it in the gear menu for this session. Confirm each lookup to send the file's SHA-256 hash to the public Civitai API.
- A missing file is shown in red and skipped, including its triggers. Reopen the file picker to refresh. Damaged or incompatible weights may still cause a loading error. Use trusted files only.

## Existing workflows

The MintxmaxLoRAManager identifier and first three output positions are unchanged. Your active stack, order, switches and strengths are stored in the workflow. Workflows using the former prompt input or fourth output need rewiring. Combine the triggers output with your prompt in a separate text node. The old preset and favourites interface is removed. Saved browser data is left untouched.

Technical reference: https://github.com/pixaroma/ComfyUI-Pixaroma (MIT). See NOTICE.txt.
