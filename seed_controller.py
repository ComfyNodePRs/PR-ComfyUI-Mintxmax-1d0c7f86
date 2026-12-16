"""Use exact decimal seeds and optionally blend the sampler's initial noise."""
import json
import math
import re

MAX_SEED = (1 << 64) - 1


def _seed(value):
    if type(value) not in (int, str) or not re.fullmatch(r"[0-9]{1,20}", str(value)):
        raise ValueError("Enter a nonnegative decimal seed.")
    value = int(value)
    if value > MAX_SEED:
        raise ValueError(f"Seed must be at most {MAX_SEED}.")
    return value


def parse(settings):
    if isinstance(settings, str) and len(settings) > 4096:
        raise ValueError("Invalid seed settings.")
    data = json.loads(settings) if isinstance(settings, str) and settings.lstrip().startswith("{") else settings
    if not isinstance(data, dict):
        data = {"seed": data}
    seed = _seed(data.get("seed"))
    secondary = _seed(data.get("secondary", 0))
    strength = data.get("strength", 0)
    if type(strength) not in (int, float) or not 0 <= strength <= 1:
        raise ValueError("Variation strength must be between 0 and 1.")
    return seed, secondary, strength


def variation_wrapper(primary, secondary, strength):
    # Constant-power interpolation for independent Gaussian noise. Generate the
    # secondary on CPU with an isolated generator so sampler RNG is untouched.
    def blend(executor, noise, *args, **kwargs):
        import torch
        sampling_seed = kwargs.get("seed", args[6] if len(args) > 6 else None)
        if sampling_seed is not None and sampling_seed != primary:
            raise ValueError("Connect this controller's seed and model to the same sampler.")
        if noise.ndim not in (4, 5) or getattr(noise, "is_nested", False):
            raise ValueError("Seed variation requires ordinary image or video noise.")
        if torch.count_nonzero(noise).item() == 0:
            return executor(noise, *args, **kwargs)
        generator = torch.Generator(device="cpu").manual_seed(secondary)
        other = torch.randn(noise.shape, generator=generator, dtype=torch.float32, device="cpu")
        other = other.to(device=noise.device, dtype=noise.dtype)
        if strength == 1:
            mixed = other
        else:
            angle = strength * math.pi / 2
            mixed = noise * math.cos(angle) + other * math.sin(angle)
        return executor(mixed, *args, **kwargs)
    return blend


class MintxmaxSeedController:
    CATEGORY = "Mintxmax"
    RETURN_TYPES = ("INT", "MODEL")
    RETURN_NAMES = ("seed", "model")
    FUNCTION = "resolve"
    SEARCH_ALIASES = ["Mintxmax seed", "seed history", "variation seed"]
    DESCRIPTION = ("The editor resolves one exact seed per queued run. For experimental "
                   "noise variation, also route MODEL through this node to the same KSampler.")

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"settings": ("MINTXMAX_SEED", {})},
                "optional": {"model": ("MODEL",)}}

    @classmethod
    def VALIDATE_INPUTS(cls, settings):
        try:
            parse(settings)
        except (ValueError, TypeError, RecursionError) as error:
            return str(error)
        return True

    def resolve(self, settings, model=None):
        seed, secondary, strength = parse(settings)
        if not strength or seed == secondary:
            return seed, model
        if model is None:
            raise ValueError("Connect MODEL through Seed Controller or set variation to 0.")
        from comfy.patcher_extension import WrappersMP
        patched = model.clone()
        key = "mintxmax.seed.initial_noise"
        patched.remove_wrappers_with_key(WrappersMP.OUTER_SAMPLE, key)
        patched.add_wrapper_with_key(WrappersMP.OUTER_SAMPLE, key,
                                     variation_wrapper(seed, secondary, strength))
        return seed, patched
