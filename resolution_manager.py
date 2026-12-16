"""Resolution validation and 2D empty latents for Mintxmax."""
import json

# Channels, spatial compression, minimum image alignment.
PROFILES = {
    "qwen21": (64, 16, 32),
    "sd": (4, 8, 8),
    "sd3_flux": (16, 8, 16),
    "flux2": (128, 16, 16),
}
MAX_SIDE = 16384
MAX_BYTES = 512 * 1024 * 1024


def resolve(settings):
    if isinstance(settings, str):
        settings = json.loads(settings)
    if not isinstance(settings, dict):
        raise ValueError("Choose a size in Resolution Manager.")
    profile = settings.get("profile", "qwen21")
    if not isinstance(profile, str) or profile not in PROFILES:
        raise ValueError("Select a supported 2D model profile.")
    channels, stride, alignment = PROFILES[profile]
    snap = settings.get("snap", "auto")
    if snap != "auto" and (type(snap) is not int or snap not in (0, 8, 16, 32, 64)):
        raise ValueError("Invalid snap step.")
    step = max(alignment, snap) if type(snap) is int and snap else alignment if snap == "auto" else 0

    def dimension(key):
        value = settings.get(key)
        if type(value) is not int or not 1 <= value <= MAX_SIDE:
            raise ValueError(f"{key} must be a whole number from 1 to {MAX_SIDE}.")
        if step:
            return max(step, ((value + step // 2) // step) * step)
        if value % alignment:
            raise ValueError(f"{key} must be a multiple of {alignment}. Enable Auto snap.")
        return value

    width, height = dimension("width"), dimension("height")
    batch = settings.get("batch", 1)
    if type(batch) is not int or not 1 <= batch <= 64:
        raise ValueError("Choose a batch size from 1 to 64.")
    shape = (batch, channels, height // stride, width // stride)
    if batch * channels * shape[2] * shape[3] * 4 > MAX_BYTES:
        raise ValueError("Empty latent exceeds 512 MiB. Lower batch size or resolution.")
    return width, height, shape, stride


class MintxmaxResolutionManager:
    CATEGORY = "Mintxmax"
    FUNCTION = "create"
    RETURN_TYPES = ("INT", "INT", "LATENT")
    RETURN_NAMES = ("width", "height", "latent")
    SEARCH_ALIASES = ["Sizes", "Aspect ratio", "Empty latent", "Mintxmax resolution"]
    DESCRIPTION = ("Choose dimensions and batch size. Optional MODEL checks the selected "
                   "2D latent profile against the actual model. Auto rounds to its alignment.")

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"settings": ("MINTXMAX_RESOLUTION", {})},
                "optional": {"model": ("MODEL",)}}

    @classmethod
    def VALIDATE_INPUTS(cls, settings):
        try:
            resolve(settings)
        except (ValueError, TypeError, RecursionError) as exc:
            return str(exc)
        return True

    def create(self, settings, model=None):
        import torch
        from comfy import model_management
        width, height, shape, stride = resolve(settings)
        if model is not None:
            latent = getattr(getattr(model, "model", None), "latent_format", None)
            if latent is None:
                raise ValueError("Cannot inspect this MODEL. Use a supported image model.")
            if getattr(latent, "latent_dimensions", 2) != 2:
                raise ValueError("This model requires a different latent layout. Use its native latent node.")
            channels = getattr(latent, "latent_channels", None)
            scale = getattr(latent, "spacial_downscale_ratio", None)
            if channels != shape[1] or (scale is not None and scale != stride):
                raise ValueError(f"{type(latent).__name__} expects {channels} channels and "
                                 f"{scale}× compression. Change the Resolution Manager profile.")
        samples = torch.zeros(shape, dtype=torch.float32, device=model_management.intermediate_device())
        return width, height, {"samples": samples}
