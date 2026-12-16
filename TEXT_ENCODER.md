# Mintxmax Load Text Encoder

Install the Mintxmax folder directly inside ComfyUI/custom_nodes. Back up your existing folder outside custom_nodes before merging. Restart the server and hard-refresh ComfyUI. No new packages are required for an existing standard ComfyUI 0.46.0 installation.

## Qwen Image 2.1

1. Put qwen3vl_8b_int8_convrot.safetensors in models/text_encoders. Weights are not bundled.
2. Add Mintxmax Load Text Encoder. New nodes prefer that exact filename if present in the root of the library. Otherwise use search. Refresh picks up new files.
3. Set type to auto. Confirm the readout shows qwen_image. You can select qwen_image manually too. The same Qwen3-VL architecture can serve several pipelines.
4. Leave device on auto to use ComfyUI defaults. CPU asks the native loader to load and offload on CPU. GPU appears only for detected CUDA, XPU and MPS devices. It requests the active accelerator while keeping ComfyUI memory management. Quantised kernels may require particular devices or ComfyUI builds.
5. Reconnect the original CLIPLoader output links to the new CLIP output. Use a Qwen Image 2.1 compatible downstream encoder to actually process prompts and reference images. This pack does not edit saved graphs, assign numeric graph IDs or turn a text-only encoder into a vision encoder.

## Browser

Favourites are stored in this browser for the current site. Selection, filter, favourites-only view, type and device travel with the workflow. Existing workflows require the same files at the same relative paths. A missing file stays flagged.

Safetensors headers supply tensor names, shapes and the dominant precision by stored bytes. Mixed weights and quantisation wrappers may differ from runtime precision. Architecture detection uses ComfyUI tensor signatures where possible, with metadata or filename estimates labelled separately. A recipe guess is not a guarantee of compatibility. Ambiguous or unrecognised encoders may require a manual type. This node handles one file, not multi-encoder workflows or GGUF-specific loaders.

For Qwen Image 2.1, a filename-based warning is available when the current graph contains exactly one native UNETLoader or Mintxmax diffusion loader. Refresh after changing that model. This check does not trace graph connections.

## Validation

Tested using synthetic headers, ComfyUI 0.46.0 detector and loader logic with model loading stubbed, simulated DOM controls, and local HTTP endpoints. No live ComfyUI rendering, GPU inference or actual ConvRot checkpoint was tested.
