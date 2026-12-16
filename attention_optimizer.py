"""Select dense attention on one model branch using ComfyUI's registry."""
import logging

KITCHEN = "comfy kitchen attention"
PYTORCH = "pytorch attention"
LOG = logging.getLogger(__name__)


def kitchen_backend(registry, model):
    if not getattr(registry, "COMFY_KITCHEN_INT8_ATTENTION_IS_AVAILABLE", False):
        return None, "INT8 module unavailable"
    implementation = registry.get_attention_function("comfy_kitchen_int8", None)
    if implementation is None:
        return None, "INT8 backend not registered"
    try:
        device = getattr(model, "load_device", None)
        if device is None:
            from comfy import model_management
            device = model_management.get_torch_device()
        probe = registry.comfy_kitchen.int8_attention_is_available
        if not probe(device):
            return None, "INT8 unsupported on this device"
    except (AttributeError, ImportError, RuntimeError, TypeError, ValueError, OSError, AssertionError):
        LOG.debug("Comfy Kitchen device check failed", exc_info=True)
        return None, "INT8 device check failed"
    return implementation, ""


class MintxmaxAttentionOptimizer:
    CATEGORY = "Mintxmax"
    RETURN_TYPES = ("MODEL",)
    RETURN_NAMES = ("model",)
    FUNCTION = "apply"
    SEARCH_ALIASES = ["ModelAttentionBackend", "Comfy Kitchen", "INT8 attention", "PyTorch attention"]
    DESCRIPTION = ("Choose dense attention for this MODEL branch. Comfy Kitchen requests "
                   "INT8 and falls back to PyTorch if the backend or device is unavailable.")

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {
            "model": ("MODEL",),
            "attention": ([KITCHEN, PYTORCH], {
                "default": KITCHEN,
                "tooltip": "Comfy Kitchen requests quantised INT8 attention. PyTorch uses native attention."
            }),
        }}

    def apply(self, model, attention=KITCHEN):
        from comfy.ldm.modules import attention as registry

        if attention not in (KITCHEN, PYTORCH):
            raise ValueError("Choose Comfy Kitchen or PyTorch attention.")
        reason = ""
        fn = None
        if attention == KITCHEN:
            fn, reason = kitchen_backend(registry, model)
        if fn is None:
            fn = registry.get_attention_function("pytorch", None)
            if fn is None:
                raise RuntimeError("ComfyUI's PyTorch attention backend is unavailable.")
        if reason:
            LOG.warning("Mintxmax Attention Optimizer: %s. Using PyTorch attention.", reason)

        branch = model.clone()
        branch.set_model_optimized_attention(fn)
        chosen = PYTORCH if reason else attention
        LOG.info("Mintxmax Attention Optimizer configured %s", chosen)
        return {"result": (branch,), "ui": {
            "mx_requested": [attention], "mx_backend": [chosen], "mx_reason": [reason]
        }}
