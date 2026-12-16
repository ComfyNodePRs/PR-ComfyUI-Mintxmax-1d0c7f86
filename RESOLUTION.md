# Mintxmax Resolution Manager

Pick a visual ratio or enter width and height. The top line shows orientation and the actual reduced ratio. The output line shows effective pixels and megapixels per image. Width and height are INT outputs. The third output is an empty 2D LATENT with the specified batch size.

## Controls

- The eight aspect buttons use 1024×1024, 1024×1280, 864×1536, 1536×864, 1248×832, 832×1248, 1152×864 and 1792×768. Hover for example uses. The cinematic ratio 21:9 reduces to 7:3.
- Lock keeps the requested ratio while editing one dimension. Swap reverses it. Selecting a preset replaces the locked ratio with the new one.
- Auto snap rounds each requested dimension to the nearest supported grid, with ties rounded up. Manual steps are 8, 16, 32 or 64 pixels. The profile minimum takes priority. Rounding can slightly change the effective ratio. Off rejects dimensions that do not fit the selected model.
- Save size stores the requested pair in the workflow, including non-aligned sizes. Starred pairs share a favourite across both orientations. Removing a preset leaves the current dimensions unchanged.
- Batch applies to this node's LATENT output. Width and height alone do not carry batch information.

## Profiles

| Profile | Channels | Spatial compression | Minimum grid |
|---|---:|---:|---:|
| Qwen Image 2.1 | 64 | 16× | 32 px |
| SD 1.x / SDXL | 4 | 8× | 8 px |
| SD3 / FLUX.1 | 16 | 8× | 16 px |
| FLUX.2 | 128 | 16× | 16 px |

Choose the profile manually. Optional MODEL checks the selected latent layout against the connected model at execution. The checks cover dimensionality, channels and available spatial compression metadata. They cannot guarantee memory availability, image quality or support for special architectures. This node targets still images. For video and other specialised layouts use the appropriate native latent generator.

Inputs allow 1–16,384 pixels per side and batches of 1–64. The initial float32 tensor is limited to 512 MiB to avoid oversized allocations. Sampling requires additional memory. Start with batch 1.

## Qwen workflow

The supplied copy keeps node 18 at 1376×768, landscape, batch 1, with all twelve sizes and four favourites. Auto snap is enabled. Model 1 provides validation. The manual latent connects directly to switch A's false input, replacing EmptyLatentImage 19. Leave switch A off and switch B on for manual size. The reference paths remain available. If a reference must preserve its original composition, compare with the encoder-provided latent.

Technical reference: Pixaroma Sizes (MIT, see NOTICE.txt). Implementation uses Mintxmax's own widget and state.
