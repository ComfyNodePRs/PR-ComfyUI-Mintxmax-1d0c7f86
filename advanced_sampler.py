"""Mintxmax defaults and guidance for ComfyUI's native KSampler."""
from copy import deepcopy


class MintxmaxAdvancedSampler:
    CATEGORY = "Mintxmax"
    FUNCTION = "sample"
    RETURN_TYPES = ("LATENT",)
    SEARCH_ALIASES = ["KSampler", "Mintxmax sampler", "denoise"]
    DESCRIPTION = ("Sample a latent with the installed ComfyUI algorithms. "
                   "Connect Seed Controller for repeatable comparisons and visual history.")

    @classmethod
    def INPUT_TYPES(cls):
        from nodes import KSampler

        schema = deepcopy(KSampler.INPUT_TYPES())
        fields = schema["required"]
        for name, default, hint in (
            ("seed", 0, "Connect Seed Controller here. Lock its seed when comparing settings."),
            ("steps", 25, "Sampling iterations. Try 20–30 for standard comparisons."),
            ("cfg", 5.0, "Guidance scale. High values can exaggerate contrast or introduce artefacts."),
            ("sampler_name", "er_sde", "The sampling algorithm. Choices come from your ComfyUI installation."),
            ("scheduler", "beta", "Controls how noise levels are distributed across steps."),
            ("denoise", 1.0, "Use 1.00 for an empty canvas. Lower values preserve more of an encoded source."),
        ):
            kind, *options = fields[name]
            config = dict(options[0]) if options else {}
            config["tooltip"] = hint
            if isinstance(kind, (list, tuple)) and default not in kind:
                default = kind[0]
            config["default"] = default
            fields[name] = (kind, config)
        return schema

    def sample(self, model, seed, steps, cfg, sampler_name, scheduler,
               positive, negative, latent_image, denoise=1.0):
        from nodes import KSampler

        return KSampler().sample(
            model=model, seed=seed, steps=steps, cfg=cfg,
            sampler_name=sampler_name, scheduler=scheduler,
            positive=positive, negative=negative,
            latent_image=latent_image, denoise=denoise,
        )
