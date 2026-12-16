"""Full-size ComfyUI PNG previews with an unchanged IMAGE output."""


class MintxmaxImageViewer:
    CATEGORY = "Mintxmax"
    FUNCTION = "view"
    RETURN_TYPES = ("IMAGE",)
    RETURN_NAMES = ("image",)
    OUTPUT_NODE = True
    SEARCH_ALIASES = ["Preview Image", "compare", "image viewer", "colour picker"]
    DESCRIPTION = "Inspect images at full resolution. Preview uses temp files. Save writes PNGs to output."

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "image": ("IMAGE",),
                "filename_prefix": ("STRING", {"default": "img"}),
                "save_mode": (["preview", "save"], {"default": "preview"}),
            },
            "hidden": {"prompt": "PROMPT", "extra_pnginfo": "EXTRA_PNGINFO"},
        }

    def view(self, image, filename_prefix="img", save_mode="preview", prompt=None, extra_pnginfo=None):
        from nodes import PreviewImage, SaveImage

        if save_mode not in ("preview", "save"):
            raise ValueError("Choose preview or save.")
        writer = SaveImage() if save_mode == "save" else PreviewImage()
        saved = writer.save_images(image, filename_prefix.strip() or "img", prompt, extra_pnginfo)
        # A dedicated key keeps the frontend from adding a second preview grid.
        return {"ui": {"mintxmax_frames": saved["ui"]["images"]}, "result": (image,)}
