"""Single text encoder loader. Inspect headers only until workflow execution."""
import asyncio
import logging
import re
from functools import lru_cache
from pathlib import Path
from types import SimpleNamespace

from aiohttp import web
import folder_paths
from server import PromptServer
from .model_info import read_header

GROUP = "text_encoders"
PREFERRED = "qwen3vl_8b_int8_convrot.safetensors"
ROUTES = PromptServer.instance.routes
# First entry is the default recipe. Alternatives are hints, never a whitelist.
PROFILES = {
    "QWEN3VL_8B": ("qwen_image", "joyimage", "ideogram4", "boogu", "minimax", "flux2"),
    "QWEN3VL_4B": ("flux3", "krea2", "fibo2", "mage", "flux2"),
    "QWEN25_7B": ("qwen_image", "longcat_image"),
    "QWEN25_3B": ("omnigen2",),
    "QWEN3_4B": ("flux2",),
    "QWEN3_8B": ("flux2",),
    "CLIP_L": ("stable_diffusion", "sd3"),
    "CLIP_H": ("stable_diffusion",),
    "CLIP_G": ("stable_cascade", "sd3"),
    "UMT5_XXL": ("wan",),
    "T5_BASE": ("stable_audio",),
    "MISTRAL3_24B_PRUNED_FLUX2": ("flux2",),
    "GPT_OSS_20B": ("lens",),
}
LABELS = {
    "QWEN3VL_8B":"Qwen3-VL 8B", "QWEN3VL_4B":"Qwen3-VL 4B",
    "QWEN25_7B":"Qwen2.5 7B", "QWEN25_3B":"Qwen2.5 3B",
    "QWEN3_4B":"Qwen3 4B", "QWEN3_8B":"Qwen3 8B",
    "UMT5_XXL":"UMT5-XXL", "T5_XXL":"T5-XXL",
}
PATTERNS = (
    ("qwen3vl8b","QWEN3VL_8B"), ("qwen3vl4b","QWEN3VL_4B"),
    ("qwen25vl7b","QWEN25_7B"), ("qwen25vl3b","QWEN25_3B"),
    ("qwen38b","QWEN3_8B"), ("qwen34b","QWEN3_4B"),
    ("umt5xxl","UMT5_XXL"), ("t5xxl","T5_XXL"), ("t5base","T5_BASE"),
    ("clipg","CLIP_G"), ("clipl","CLIP_L"), ("cliph","CLIP_H"),
)


def clip_types():
    from nodes import CLIPLoader
    return list(CLIPLoader.INPUT_TYPES()["required"]["type"][0])


def gpu():
    try:
        from comfy import model_management
        device = model_management.get_torch_device()
        if device.type in {"cuda", "xpu", "mps"}:
            return device
    except (ImportError, AttributeError, RuntimeError, AssertionError):
        pass
    return None


def path_for(name):
    if (not isinstance(name, str) or not name or Path(name).is_absolute()
            or ".." in Path(name).parts or name not in folder_paths.get_filename_list(GROUP)):
        raise ValueError("Select an installed text encoder. Refresh if it was moved.")
    return Path(folder_paths.get_full_path_or_raise(GROUP, name))


def guess(value):
    key = re.sub("[^a-z0-9]", "", str(value).lower())
    return next((code for pattern,code in PATTERNS if pattern in key), "")


def signature(data):
    # ComfyUI 0.46's detector reads tensor keys and dimensions. No tensor allocation.
    try:
        from comfy.sd import detect_te_model
        shapes = {k: SimpleNamespace(shape=tuple(v["shape"])) for k,v in data.items()}
        detected = detect_te_model(shapes)
        if detected:
            return detected.name
    except (ImportError, AttributeError, KeyError, IndexError, TypeError, ValueError, RuntimeError):
        pass
    return ""


@lru_cache(maxsize=96)
def inspect_file(path, size, modified):
    warnings = []
    code = ""
    source = "Unknown"
    filename = guess(path.stem)
    hint = re.search(r"bf16|fp16|fp8|int8|fp32|int4", path.stem, re.I)
    precision = hint[0].upper()+" (name)" if hint else "Unknown"
    invalid = False
    if path.suffix.lower() == ".safetensors":
        try:
            data, meta, counts = read_header(path)
            precision = counts.most_common(1)[0][0]
            if len(counts) > 1:
                precision += " + mixed"
            code = signature(data)
            if code:
                source = "Tensor signature"
            else:
                code = guess(meta.get("modelspec.architecture", "")) or guess(meta.get("model_type",""))
                if code:
                    source = "Metadata"
            if code == "T5_XXL" and filename == "UMT5_XXL":
                code, source = filename, "T5 signature + filename"
            if code and filename and code != filename:
                warnings.append("Filename conflicts with detected architecture. Check the model card.")
            if hint and not any(t.startswith(hint[0].upper()) for t in counts):
                warnings.append("Filename and stored tensor types differ. Check the quantisation format.")
            if any("lora_up." in k or "lora_A." in k for k in data):
                warnings.append("Possible LoRA. A full encoder is required.")
                invalid = True
            if not code and any(k.endswith("transformer_blocks.0.attn.to_q.weight") for k in data):
                warnings.append("Possible diffusion weights. Select a text encoder instead.")
                invalid = True
        except (ValueError, TypeError, IndexError, KeyError, RecursionError, OverflowError):
            warnings.append("Unreadable or incomplete header. Verify the file before loading.")
            invalid = True
    else:
        warnings.append("Only safetensors files support header inspection.")
    if not code and filename and not invalid:
        code, source = filename, "Filename estimate"
        warnings.append("Unverified architecture. Confirm the encoder type.")
    profiles = PROFILES.get(code, ()) if not invalid else ()
    if not profiles:
        warnings.append("No reliable automatic type. Select type manually using the model card.")
    elif len(profiles) > 1:
        warnings.append("Shared encoder. Check the selected type against your diffusion model.")
    return dict(code=code, architecture=LABELS.get(code,code.replace("_"," ") or "Unknown"),
                source=source, size=size, precision=precision, profiles=profiles, warnings=warnings)


def info(name):
    path = path_for(name)
    stat = path.stat()
    result = inspect_file(path,stat.st_size,stat.st_mtime_ns)
    supported = clip_types()
    preferred = next(iter(result["profiles"]), None)
    return {**result, "auto":preferred if preferred in supported else None}


def resolve(clip_name, selected, device):
    meta = info(clip_name)
    recipe = meta["auto"] if selected == "auto" else selected
    if not recipe or recipe not in clip_types():
        raise ValueError("Cannot resolve encoder type. Choose a supported type manually.")
    if device not in ("auto","default","cpu","gpu") or (device=="gpu" and gpu() is None):
        raise ValueError("GPU unavailable or invalid device. Choose Auto or CPU.")
    if meta["profiles"] and recipe not in meta["profiles"]:
        logging.warning("Mintxmax: check encoder %s with type %s.",meta["architecture"],recipe)
    return recipe


class MintxmaxLoadTextEncoder:
    CATEGORY = "Mintxmax"
    FUNCTION = "load_clip"
    RETURN_TYPES = ("CLIP",)
    SEARCH_ALIASES = ["CLIPLoader", "Mintxmax CLIP", "Qwen3VL"]
    DESCRIPTION = "Load a single encoder. Auto prefers Qwen Image for Qwen3-VL 8B. Verify the type for shared encoders."

    @classmethod
    def INPUT_TYPES(cls):
        devices = ["auto","cpu"]
        if gpu() is not None:
            devices.append("gpu")
        return {"required":{
            "clip_name": ("MINTXMAX_ENCODER", {}),
            "type": (["auto"]+clip_types(), {"default":"auto"}),
            "device": (devices, {"default":"auto"}),
        }}

    @classmethod
    def VALIDATE_INPUTS(cls,clip_name,type,device):
        try:
            resolve(clip_name,type,device)
        except (ValueError,OSError) as e:
            return str(e)
        return True

    @classmethod
    def IS_CHANGED(cls,clip_name,type,device):
        stat = path_for(clip_name).stat()
        return (clip_name,type,device,stat.st_size,stat.st_mtime_ns)

    def load_clip(self,clip_name,type="auto",device="auto"):
        from nodes import CLIPLoader
        recipe = resolve(clip_name,type,device)
        if device != "gpu":
            return CLIPLoader().load_clip(clip_name,recipe,"cpu" if device=="cpu" else "default")
        from comfy import sd
        target = gpu()
        if target is None:
            raise ValueError("No accelerator available.")
        clip = sd.load_clip(ckpt_paths=[str(path_for(clip_name))],
                            embedding_directory=folder_paths.get_folder_paths("embeddings"),
                            clip_type=getattr(sd.CLIPType,recipe.upper()),
                            model_options={"load_device":target})
        return (clip,)


def catalog():
    rows = []
    for name in folder_paths.get_filename_list(GROUP):
        try:
            path = Path(folder_paths.get_full_path_or_raise(GROUP,name))
            rows.append({"name":name,"size":path.stat().st_size})
        except (OSError,ValueError):
            continue
    return {"rows":rows,"preferred":PREFERRED}


@ROUTES.get("/mintxmax/encoders")
async def list_encoders(request):
    return web.json_response(await asyncio.to_thread(catalog),headers={"Cache-Control":"no-store"})


@ROUTES.get("/mintxmax/encoders/info")
async def encoder_info(request):
    try:
        details = await asyncio.to_thread(info,request.query.get("name"))
    except (OSError,ValueError):
        raise web.HTTPNotFound(text="Encoder unavailable.")
    return web.json_response(details,headers={"Cache-Control":"no-store"})
