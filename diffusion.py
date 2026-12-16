"""Delegate all loading, precision and offloading decisions to ComfyUI."""
from collections import deque
from threading import Lock
from pathlib import Path

import folder_paths

RECENT = deque(maxlen=12)
LOCK = Lock()
GROUP = "diffusion_models"
PREFERRED = "qwen_image_2.1_int8_convrot.safetensors"


def choices():
    from nodes import UNETLoader
    return list(UNETLoader.INPUT_TYPES()["required"]["weight_dtype"][0])


def model_path(name):
    if not isinstance(name, str) or not name or Path(name).is_absolute() or ".." in Path(name).parts:
        raise ValueError("Select a model from the diffusion model library.")
    if name not in folder_paths.get_filename_list(GROUP):
        raise ValueError("Model unavailable. Refresh the library and select an installed model.")
    return Path(folder_paths.get_full_path_or_raise(GROUP, name))


class MintxmaxLoadDiffusionModel:
    CATEGORY = "Mintxmax"
    RETURN_TYPES = ("MODEL",)
    FUNCTION = "load_unet"
    DESCRIPTION = "Browse diffusion weights. Uses ComfyUI's native Load Diffusion Model loader."
    SEARCH_ALIASES = ["UNETLoader", "Mintxmax UNet", "diffusion browser"]

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {
            "unet_name": ("MINTXMAX_DIFFUSION_FILE", {}),
            "weight_dtype": (choices(), {"default": "default"}),
        }}

    @classmethod
    def VALIDATE_INPUTS(cls, unet_name, weight_dtype):
        try:
            model_path(unet_name)
        except (ValueError, OSError):
            return "Choose an installed diffusion model. Refresh if the model was moved."
        return True if weight_dtype in choices() else "Unsupported weight dtype."

    @classmethod
    def IS_CHANGED(cls, unet_name, weight_dtype):
        info = model_path(unet_name).stat()
        return (unet_name, weight_dtype, info.st_size, info.st_mtime_ns)

    def load_unet(self, unet_name, weight_dtype):
        from nodes import UNETLoader
        valid = self.VALIDATE_INPUTS(unet_name, weight_dtype)
        if valid is not True:
            raise ValueError(valid)
        output = UNETLoader().load_unet(unet_name, weight_dtype)
        with LOCK:
            if unet_name in RECENT:
                RECENT.remove(unet_name)
            RECENT.appendleft(unet_name)
        return output
