# Mintxmax Attention Optimizer

Install the complete Mintxmax directory in ComfyUI/custom_nodes and restart ComfyUI. No extra packages are required for the PyTorch path in ComfyUI 0.46.0. Existing workflows using ModelAttentionBackend remain unchanged. To update an existing graph, replace its attention node between the LoRA Manager and sampler.

Route the LoRA Manager MODEL output to this node, then connect its model output to the sampler. The optimizer clones the input model patcher and changes only the dense attention implementation on this branch. It does not change model weights, LoRA strengths, CLIP or VAE precision.

- Comfy Kitchen attention is requested by default to match the supplied workflow. It requires ComfyUI's registered INT8 function and a successful device capability check.
- PyTorch attention requests ComfyUI's PyTorch implementation directly.
- Requested shows the selection before execution. SET identifies the configured implementation. FALLBACK explains why PyTorch was selected instead of INT8. An unavailable module, missing registration, unsupported device or failed device check triggers fallback. The server logs the decision too.
- This is a configuration readout, not a kernel profiler. Individual operations can use different paths. A later sampling error, out-of-memory event or incompatible tensor shape is not silently retried. Select PyTorch manually to troubleshoot. Compare speed and peak GPU memory after warm-up using the same seed, prompt, dimensions and sampler settings.

The node uses the ComfyUI 0.46.0 attention registry and model patcher API. The companion JS readout does not store extra values in workflow widgets. The tests used actual registry lookup and patch setter logic with simulated models, devices, kernels and UI controls. Live ComfyUI rendering and GPU generation were not tested.

References
- https://github.com/Comfy-Org/ComfyUI/blob/v0.46.0/comfy_extras/nodes_model_advanced.py
- https://github.com/Comfy-Org/ComfyUI/blob/v0.46.0/comfy/ldm/modules/attention.py
- https://github.com/Comfy-Org/embedded-docs/blob/main/comfyui_embedded_docs/docs/ModelAttentionBackend/en.md
- https://github.com/pixaroma/ComfyUI-Pixaroma (technical reference for isolated model changes, see NOTICE.txt)
