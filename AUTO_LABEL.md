# Mintxmax Auto Label Restore · experimental

This separate node automatically places supplied artwork on a single product. The manual Product Identity Restore node remains available.

## Install on Vast.ai

In a terminal using the same Python environment as ComfyUI, run the following after cloning the pack as Mintxmax. Stop ComfyUI first if other extensions are using the packages being updated.

```bash
cd /workspace/ComfyUI/custom_nodes/Mintxmax
# Use the same Python interpreter/environment as ComfyUI.
python -m pip install 'kornia==0.9.2' 'kornia-rs==0.2.0' 'safetensors>=0.5'
# Only if OpenCV is missing or incompatible (avoid multiple OpenCV distributions):
# python -m pip install 'opencv-python-headless==4.11.0.86'
python install_auto.py --download
```

For a Manager or ZIP installation, navigate to the actual installed node directory instead. Restart ComfyUI and refresh the browser. Without --download the script only verifies a local installation. Move a damaged file aside manually before reinstalling. With --download the installer fetches the roughly 6 MB XFeat safetensors from https://huggingface.co/kornia/xfeat and verifies the SHA-256 published in the model card. It uses ComfyUI's models directory under mintxmax/xfeat.safetensors. Weights are not bundled. XFeat and the Kornia checkpoint are Apache-2.0. See https://github.com/verlab/accelerated_features and https://huggingface.co/kornia/xfeat for authors and terms.

The setup script uses existing dependencies and does not install or upgrade packages. The optional manual pip commands above can affect packs which pin older versions; review the environment before running them. The tested OpenCV build is opencv-python-headless 4.11.0.86. Matching runs locally on CPU. No photos are sent to a model service.

## Inputs and outputs

1. **photo** is the finished generated photo with the incorrect label.
2. **product** is a clear real photograph of the same product. Use a similar angle with the entire label visible.
3. **artwork** is the authentic front-facing design. Crop it to the visible printed face, excluding printer marks and back panels. Leave the backing opaque for a sticker. For direct print use transparent PNG lettering.
4. **artwork_mask** is the artwork loader's MASK output. White indicates transparency. Both supplied workflows connect this automatically.

Queue once. The node returns the photo, affected-area mask, projected artwork on black and status. Check the status on the node. The viewer can download the selected PNG. No manual editor or label masking is required. One shared reference or a matching batch is supported.

## How it works

XFeat and SIFT match landmarks between all three images. Robust perspective fits must agree and cover enough of the artwork. Local residuals adjust small curves. The projected artwork footprint defines the label mask. For sparse transparent artwork, nearby high-contrast remnants are estimated and inpainted before overlaying the supplied pixels. The mask includes that cleanup. This is feature-based localisation, not a trained packaging segmentation network.

No generative model redraws text. Warping resamples artwork and can soften fine print. The node prioritizes artwork colour over simulated lighting. It cannot reliably handle severe curvature, occlusion, full wraparound designs, blank packaging, changed viewpoints or heavily hallucinated layouts. Transparent cleanup can leave old characters or remove nearby details. A passing match measures geometry, not spelling or commercial approval. Always compare with the official design at 1:1.

If confidence checks fail, the affected frame is returned unchanged with empty mask and label plus a warning. Missing setup also returns a warning. Missing image files still fail ComfyUI's normal input validation before execution.
