# ComfyUI-Mintxmax
A creative suite of custom ComfyUI nodes for designers and AI creators.

Seventeen custom nodes targeting ComfyUI 0.46.0 and frontend 1.59.6. [Attention Optimizer](ATTENTION.md) selects Comfy Kitchen INT8 or PyTorch attention on one model branch.

## Install on Vast.ai

Run these commands in a JupyterLab terminal with Git access to this repository. For private repositories, configure authentication first. Use a read-only deploy key on rented servers. Never put tokens in the repository or clone URL.

For an existing installation, back up the Mintxmax folder outside custom_nodes. The following stages the new copy before moving the old installation.

```bash
bash <<'INSTALL'
set -e
cd /workspace/ComfyUI
stage=$(mktemp -d /workspace/mintxmax-install.XXXXXXXX)
git clone https://github.com/mintxmax/ComfyUI-Mintxmax.git "$stage/Mintxmax"
test -f "$stage/Mintxmax/__init__.py"
test -f "$stage/Mintxmax/js/lora.js"
if [ -e custom_nodes/Mintxmax ]; then
    mv custom_nodes/Mintxmax "$stage/previous"
    echo "Backup saved in $stage/previous"
fi
mv "$stage/Mintxmax" custom_nodes/Mintxmax
INSTALL
```

For SSH authentication replace the HTTPS URL with `git@github.com:mintxmax/ComfyUI-Mintxmax.git`. Restart the ComfyUI server, hard-refresh your browser and search for Mintxmax.

## Update

```bash
cd /workspace/ComfyUI/custom_nodes/Mintxmax && git pull --ff-only
```

Restart ComfyUI and hard-refresh the browser again. Keep a single installation. Do not extract old pack ZIPs into this Git checkout.

## Node inventory

| Menu name | Stable workflow ID | Implementation |
|---|---|---|
| Mintxmax Text Echo | Mintxmax | text_echo.py |
| Mintxmax Load Image | MintxmaxLoadImage | load_image.py |
| [Mintxmax Load Image mini](IMAGE_MINI.md) | MintxmaxLoadImageMini | load_image_mini.py |
| Mintxmax Load Diffusion Model | MintxmaxLoadDiffusionModel | diffusion.py |
| Mintxmax Load Text Encoder | MintxmaxLoadTextEncoder | text_encoder.py |
| Mintxmax Load VAE | MintxmaxLoadVAE | vae.py |
| Mintxmax LoRA Manager | MintxmaxLoRAManager | lora_manager.py |
| Mintxmax Attention Optimizer | MintxmaxAttentionOptimizer | attention_optimizer.py |
| [Mintxmax Smart Prompt](SMART_PROMPT.md) | MintxmaxSmartPrompt | smart_prompt.py |
| [Mintxmax Seed Controller](SEED.md) | MintxmaxSeedController | seed_controller.py |
| [Mintxmax Resolution Manager](RESOLUTION.md) | MintxmaxResolutionManager | resolution_manager.py |
| [Mintxmax Qwen Image Encoder](QWEN_ENCODER.md) | MintxmaxQwenImageEncoder | qwen_image_encoder.py |
| [Mintxmax Advanced Sampler](SAMPLER.md) | MintxmaxAdvancedSampler | advanced_sampler.py |
| [Mintxmax Image Viewer](VIEWER.md) | MintxmaxImageViewer | image_viewer.py |
| [Mintxmax Product Identity Restore](RESTORE.md) | MintxmaxProductIdentityRestore | product_restore.py |
| [Mintxmax Auto Label Restore](AUTO_LABEL.md) | MintxmaxAutoLabelRestore | auto_label.py |
| [Mintxmax Performance Monitor](PERFORMANCE.md) | MintxmaxPerformanceMonitor | performance_monitor.py |

Text Echo returns its input unchanged. See the other included guides for model selection, local libraries, optional network features and testing limitations.

## Adding nodes

Put each new Python implementation in its own module. Keep custom interface code under js. Import the new class and append a row to _NODES in __init__.py. Preserve existing IDs, widget order, socket order and saved state formats. Commit implementation, UI and registration changes together. Keep __init__.py and js/ at the repository root.
