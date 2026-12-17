# Mintxmax Product Identity Restore

This is a manual label compositor. It copies real pixels from a photograph or print artwork. It cannot reconstruct missing type or automatically detect the label. Use an opaque, high-resolution label that covers all incorrect lettering. Transparent areas show the generated image beneath.

## First run

1. Connect the generated image to **photo** and the original product to **product**. Use a fixed seed for generated photos. For a finished shot, use the repair-only workflow to avoid rerunning diffusion.
2. Leave Apply off and queue once. The output initially matches the input photo. The editor gets a preview of the first frame.
3. Open the editor. On the left, drag the four handles to the printed area on the real product. The gold handle marks the top left. Keep the remaining corners in clockwise order. On the right, match the four corners to the same area on the generated product. Move the Before/After slider to reveal the unedited surface.
4. Start with Flat. Cylinder wraps a flat source horizontally. Vertical bend adjusts the curvature of the top and bottom edges. Tapered also narrows one end. For a label already curved in the reference, start with Flat to avoid doubling curvature.
5. Enable Mesh for a separate nine-point grid. It uses four bilinear patches. Switching it off retains the four outer corners and discards inner adjustments. Avoid crossing the handles.
6. Adjust Shading and Highlights to blend broad light variations. Reduce both to zero to preserve the source colours. Feather softens the inside edges. Hide guides for a clean comparison.
7. Choose **Apply & close**, then queue again. Inspect the final image at 1:1 in Image Viewer and use Download. Save the workflow to retain the placement. Disable Apply to see the original again.

## Optional inputs

- **artwork** replaces the product source. Connect its corresponding ComfyUI transparency mask to **artwork_mask**. White is transparent. Select Whole source for prepared flat artwork.
- **protect** takes a mask at the photo resolution. White keeps the original photo, useful where a petal or hand crosses the label.
- Outputs are the composited photo, the applied area as a mask and the projected RGB label on black. Use the mask for coverage.

## Limits

The editor shows previews up to 1200 pixels per side. The final operation runs at the photo's original resolution using CPU memory and ComfyUI's NumPy, SciPy and Pillow dependencies. Preview images reside in a six-entry in-memory server cache. If expired or after reopening, click Refresh and queue again. The first frame drives the editor and all batch frames share placement. Recheck placement whenever the product moves.

Lighting uses a blurred luminance estimate. Reflective foil, transparent packaging, occlusions and very small text require manual checking. Check the label against the approved artwork before publishing.
