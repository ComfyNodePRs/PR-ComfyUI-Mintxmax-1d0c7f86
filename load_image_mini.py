"""Compact reference loader. Preview preferences never affect execution."""
import json
import numpy as np
import torch
from .load_image import MintxmaxLoadImage, read_pixels, source


def unpack(reference):
    if not isinstance(reference, str) or not reference:
        raise ValueError("Select an image in Mintxmax Load Image mini.")
    # Also accept a plain input-relative filename for API clients.
    data = json.loads(reference) if reference.lstrip().startswith("{") else {"image": reference}
    if not isinstance(data, dict) or not isinstance(data.get("image"), str):
        raise ValueError("Invalid image selection.")
    crop = data.get("crop")
    if crop is not None:
        if (not isinstance(crop, list) or len(crop) != 4 or
                any(type(v) is not int for v in crop)):
            raise ValueError("Use a crop rectangle in whole pixels.")
        x, y, w, h = crop
        if min(x, y) < 0 or min(w, h) < 1:
            raise ValueError("Crop must have positive width and height.")
    return data["image"], crop


class MintxmaxLoadImageMini:
    CATEGORY = "Mintxmax"
    RETURN_TYPES = ("IMAGE",)
    RETURN_NAMES = ("image",)
    FUNCTION = "load"
    SEARCH_ALIASES = ["Load Image Mini", "Reference Image", "Mintxmax Mini"]
    DESCRIPTION = ("Choose a reference image. Fit, Fill and Original change only the preview. "
                   "Apply Crop changes the output. The switch toggles ComfyUI bypass.")

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"reference": ("MINTXMAX_MINI_REFERENCE", {})}}

    @classmethod
    def VALIDATE_INPUTS(cls, reference):
        try:
            image, _ = unpack(reference)
        except ValueError as exc:
            return str(exc)
        return MintxmaxLoadImage.VALIDATE_INPUTS(image)

    @classmethod
    def IS_CHANGED(cls, reference):
        image, crop = unpack(reference)
        return MintxmaxLoadImage.IS_CHANGED(image), tuple(crop or ())

    def load(self, reference):
        image, crop = unpack(reference)
        pixels = read_pixels(source(image))
        if crop is not None:
            x, y, w, h = crop
            if x + w > pixels.shape[2] or y + h > pixels.shape[1]:
                raise ValueError("The saved crop exceeds the current image. Reset or redraw the crop.")
            pixels = pixels[:, y:y+h, x:x+w]
        return (torch.from_numpy(np.ascontiguousarray(pixels[..., :3])),)
