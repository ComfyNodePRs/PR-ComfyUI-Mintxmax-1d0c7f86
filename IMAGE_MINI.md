# Mintxmax Load Image mini

One reference in, one IMAGE output. Add as many instances as you need. This compact node shares the input folder, thumbnail service and source decoder with Mintxmax Load Image. No extra dependencies are required.

## Using the node

- Drop a PNG, JPEG or WebP onto the node or choose Upload. ComfyUI stores it in its input folder.
- Browse opens the visual library. Search by filename or subfolder. Toggle Grid and List, or select Recent for the last 24 selections, uploads and observed runs on this browser and site. Only files still present are listed. The selected item has a mint outline. Thumbnails load as you scroll.
- Fit shows the entire image. Fill centres the image and clips excess edges in the preview. Original loads the full file and displays one source pixel per CSS pixel at normal canvas zoom. Scroll to inspect it. Fit and Fill use a reduced preview. The footer always reports the original oriented dimensions.
- Crop opens a separate editor. Drag in either direction or enter X, Y, width and height in original image pixels. Apply crop changes the output without altering the source. Cancel discards edits. To clear the crop, use Full image then Apply crop. The same rectangle applies to all frames. Choose a different file to start with a clean crop.
- On and Off toggle ComfyUI's native bypass for this instance. A bypassed source supplies no reference. If the frontend hides bypassed controls, select the node and press Ctrl+B to restore it. Do not bypass a source required by another node without providing an alternative.

Workflow JSON stores the input-relative filename, crop, view preferences and native mode. Files are not embedded. Keep the same relative paths when moving to a different instance. The API accepts reference as an input-relative filename or a JSON string such as `{"image":"refs/bottle.png","crop":[40,20,600,800]}`. A null crop returns the full resolution. Use the full Load Image node for a MASK output.

## Qwen Image 2.1

The accompanying workflow uses Mini for references 5, 6, 16 and 17. Node 5 also supplies GetImageSize, so leave it on when using that size path. Changing its crop can affect the dimensions used there. The other three start bypassed. Only IMAGE connections were in use. This node does not provide the third-party image_info output.

Tested with sample image files, local HTTP endpoints and simulated frontend controls. Real ComfyUI rendering and end-to-end GPU generation have not been verified.
