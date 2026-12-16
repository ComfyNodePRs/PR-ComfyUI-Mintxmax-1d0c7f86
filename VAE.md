# Mintxmax Load VAE

Extract the Mintxmax folder into ComfyUI/custom_nodes. Back up an existing installation outside custom_nodes first. Restart ComfyUI and hard-refresh your browser. No new packages or weights are bundled.

## Qwen Image 2.1

Put qwen_image_2.1_vae_bf16.safetensors in models/vae. Add Mintxmax Load VAE and keep Auto selected. Connect its VAE output to both the reference image encoder and the final VAE Decode input. The optional model input accepts a MODEL output from your diffusion loader. Connect it for the strongest compatibility checks, especially in a graph with multiple models. It introduces a dependency on model loading, so avoid routing a downstream model back into this input.

## Selection and validation

- Auto prefers the connected model's latent format. Without a connection, it considers a single UNETLoader or Mintxmax Load Diffusion Model filename in the execution prompt. If neither loader is present, it looks for Qwen Image 2.1 by default. Unknown or ambiguous targets require a manual selection or a supported MODEL connection.
- Matching covers common Qwen Image, SD 1.x, SDXL, SD3, FLUX and Wan variants. Safetensors signatures identify the Qwen Image 2.1 and Wan layouts. Other families rely largely on names. Auto favours tensor signatures, then the requested Qwen filename and then metadata. Tied top matches require a manual choice. Approximate VAEs and pixel space are manual options.
- The browser previews the match from loader filenames. Click Refresh after changing a diffusion model or adding files. The actual connected MODEL takes priority at execution, so a preview can differ from the final selection. Click a filename to pin it instead of using Auto. A missing pinned file is never silently replaced.
- ComfyUI performs native VAE loading and validation. The node checks latent channel count where available for Auto or a connected MODEL. It also compares latent dimensionality with a connected MODEL. Shape agreement cannot prove identical scaling, training or output quality. For unconnected manual selections, family warnings are advisory.
- Precision is the dominant stored tensor type by bytes, with mixed types marked. Filename estimates are labelled. File size is disk size. Neither value describes actual VRAM use. Only load files from trusted sources.
- Selection and filters belong to the workflow. Favourites are saved in browser storage for this site. Numeric node IDs belong to the workflow. This update makes no edits to existing graphs.

Validated with synthetic tensor headers and simulated frontend controls using ComfyUI 0.46.0 VAELoader logic with weight loading and VAE construction stubbed. Real GPU inference and the live ComfyUI interface were not tested.
