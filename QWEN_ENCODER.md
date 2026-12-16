# Mintxmax Qwen Image Encoder

Connect a Qwen Image 2.1 CLIP and its matching VAE. Connect Smart Prompt to **prompt**, or write in **Prompts**. Connected strings take precedence. Turning off either prompt sends empty text to that branch while retaining reference conditioning. The outputs are positive, negative and latent in native order.

## References

Start with four slots. **+ Add** and **−** adjust the last slot between 1 and 16. Removing a linked slot asks before disconnecting it. Each checkbox excludes a reference without rewiring. A bypassed Mini loader stays bypassed until enabled upstream. Slot labels show direct connections. Execution uses the images actually supplied by ComfyUI.

Use **Setup** to enable numbered roles and notes. Select a role and open **Edit** for specific instructions. Identity adds a request to preserve features and proportions. It does not perform biometric matching or guarantee likeness. General with no note adds nothing.

In either prompt, write @3 to target physical slot 3. If slot 2 is off and slots 1 and 3 are active, @3 becomes <image2>. Smart Prompt tags such as <image2> refer to the second active image. Missing tags are removed, so review the surrounding text after disabling a reference.

## Output size

The native TextEncodeQwenImage21 implementation handles Qwen vision input, VAE encoding and latent creation. The first active image sets the canvas. 1024 targets roughly one megapixel with sides rounded to multiples of 32. Zero retains source dimensions rounded to 32. With no images, the canvas is square and zero defaults to 1024. Only the first frame per slot is used. Without a VAE, references go through vision only.

## Experimental mixing

Enable **Setup → Experimental strength and regions**. Set percentages in References and choose an output region in Edit. Zero excludes a slot. Regions describe output space, without cropping the input. Use Full for the entire canvas.

The sampler blends native conditioning groups on both branches. For example, with full-frame weights 100/80/60, the groups are all three images at 60%, the first two at 20%, and the first alone at 20%. Each location receives a total weight of 100%, with text-only conditioning covering any remainder. These shares cannot guarantee a specific degree of visual similarity. Roles and image tags are renumbered within each group.

Each additional group repeats encoding and may increase sampling time and VRAM. More than eight groups raises an error before encoding. Start with two images, use a fixed seed, and compare against native mode. Disable mixing for a single native pass. Check model-specific caches and regional results on your hardware before production use.
