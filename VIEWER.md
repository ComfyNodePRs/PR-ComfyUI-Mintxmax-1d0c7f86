# Mintxmax Image Viewer

Connect an IMAGE from VAE Decode. The output passes the original tensor through unchanged. New nodes use **preview** for temporary PNGs. **save** writes a PNG per frame in the ComfyUI output directory using the filename prefix. A separate Save Image node can write another copy. Both modes use ComfyUI's normal 8-bit PNG conversion and metadata settings.

## Inspect

Fit displays the original PNG at the largest size that keeps the entire image visible. Any unused space matches the node surface. Transparency in the file is preserved.

- Use the wheel over the image to zoom around the pointer. Drag to pan. Double-click or choose **Fit** to recenter.
- **Full screen** opens a browser-window viewer. Press Escape or Exit to close. **1:1** maps a source pixel to one CSS pixel. Use full screen to avoid graph zoom.
- Select **Pick**. Click a pixel to see its browser RGB and HEX values. Click the HEX swatch to copy it. Toggle Pick off to pan again. Transparent pixels may lose RGB information in the browser.
- **Copy PNG** and **Download** use the full selected result. Clipboard access depends on browser support, a secure connection and permissions. Downloaded PNGs may include prompts and workflow metadata.

## History

The strip keeps the latest batch and up to 24 earlier frames. Workflow saves store file references and the selected index. Files must still exist on the same server to reopen. Temporary previews may expire after restart. Download important results or use save mode.
