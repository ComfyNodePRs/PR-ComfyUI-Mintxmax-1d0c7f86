"""Inspect only safetensors headers. No torch.load or model allocations."""
import json
import re
from collections import Counter
from pathlib import Path
from types import SimpleNamespace

import folder_paths

TYPES = {"F16":"FP16","BF16":"BF16","F32":"FP32","F64":"FP64","I8":"INT8","U8":"UINT8",
         "F8_E4M3":"FP8 E4M3","F8_E5M2":"FP8 E5M2","F8_E4M3FN":"FP8 E4M3"}
FAMILIES = {
    "Qwen Image 2.1": (r"qwenimage21", "Qwen Image 2.1 VAE", [("Qwen3-VL 8B",r"qwen3vl8b")]),
    "Qwen Image": (r"qwenimage(?!21)", "Qwen Image VAE", [("Qwen2.5-VL 7B",r"qwen25vl7b")]),
    "FLUX.1": (r"^(?:ae|flux1?ae|flux1?vae)", "FLUX.1 AE", [("CLIP-L",r"clipl"),("T5-XXL",r"t5xxl")]),
    "FLUX.2 Klein 9B": (r"flux2", "FLUX.2 VAE", [("Qwen3 8B",r"qwen38b")]),
    "FLUX.2 Klein 4B": (r"flux2", "FLUX.2 VAE", [("Qwen3 4B",r"qwen34b")]),
    "Wan 2.1": (r"wan21", "Wan 2.1 VAE", [("UMT5-XXL",r"umt5xxl")]),
    "SDXL": (r"sdxl", "SDXL VAE", [("CLIP-L",r"clipl"),("CLIP-G",r"clipg")]),
    "SD 1.x": (r"sd15|vaeftmse", "SD 1.x VAE", [("CLIP-L",r"clipl")]),
}


def simple(name):
    return re.sub("[^a-z0-9]", "", name.lower())


def family(name):
    key = simple(name)
    for token, label in [
        ("qwenimage21","Qwen Image 2.1"), ("qwenimage","Qwen Image"),
        ("flux2klein9b","FLUX.2 Klein 9B"), ("flux2klein4b","FLUX.2 Klein 4B"),
        ("flux2","FLUX.2"), ("flux1","FLUX.1"), ("wan21","Wan 2.1"),
        ("wan22","Wan 2.2"), ("sdxl","SDXL"), ("sd15","SD 1.x"), ("sd35","SD 3.5"),
        ("zimage","Z-Image"), ("ltxv","LTX Video"), ("hunyuanvideo","Hunyuan Video")]:
        if token in key:
            return label
    return ""


def read_header(path):
    with path.open("rb") as f:
        size = int.from_bytes(f.read(8), "little")
        total = path.stat().st_size - size - 8
        if not 2 <= size <= 32*1024**2 or total <= 0:
            raise ValueError("Invalid or oversized safetensors header.")
        data = json.loads(f.read(size))
    if not isinstance(data, dict):
        raise ValueError("Invalid header.")
    meta = data.pop("__metadata__", {})
    if not data or not isinstance(meta,dict):
        raise ValueError("Missing tensor data.")
    sizes = Counter()
    end = 0
    for item in sorted(data.values(), key=lambda t:t["data_offsets"]):
        a,b = item["data_offsets"]
        if a != end or not a <= b <= total or not isinstance(item["shape"],list):
            raise ValueError("Incorrect tensor offsets.")
        end = b
        dtype = item["dtype"]
        if not isinstance(dtype,str) or len(dtype)>32:
            raise ValueError("Invalid dtype.")
        sizes[TYPES.get(dtype,dtype)] += b-a
    if end != total:
        raise ValueError("File length mismatch.")
    return data,meta,sizes


def identify(data,meta):
    keys = set(data)
    for prefix in ("model.diffusion_model.", "diffusion_model.", "model.", ""):
        if all(prefix+k in keys for k in ("txt_in.text_norm.weight","modulation.1.weight",
                "transformer_blocks.0.attn.norm_q.weight","img_in.weight","proj_out.weight")) and any(
                prefix+"transformer_blocks.0.img_mlp."+k+".weight" in keys for k in ("gate_up","proj")):
            return "Qwen Image 2.1", "Tensor keys"
    try:
        from comfy import model_detection as md
        shapes = {k:SimpleNamespace(shape=tuple(v["shape"])) for k,v in data.items()}
        prefix = md.unet_prefix_from_state_dict(shapes)
        cfg = md.detect_unet_config(shapes,prefix) or {}
        kind = cfg.get("image_model")
        if kind:
            label = {"flux":"FLUX.1","flux2":"FLUX.2","qwen_image":"Qwen Image",
                     "qwen_image21":"Qwen Image 2.1","wan2.1":"Wan","wan":"Wan"}.get(kind,kind)
            return label,"ComfyUI tensor signatures"
        if cfg.get("context_dim") in (768,2048):
            return ("SDXL" if cfg["context_dim"]==2048 else "SD 1.x"),"Tensor shapes"
    except Exception:
        # Some detectors require actual weight values. Never load them for preview.
        pass
    for key in ("modelspec.architecture","architecture","model_type","base_model"):
        found = family(str(meta.get(key,"")))
        if found:
            return found,"File metadata"
    return "",""


def inspect_model(path):
    warnings = []
    guess = family(path.stem)
    found = source = ""
    match = re.search(r"bf16|fp16|fp8|int8|fp32|int4",path.stem,re.I)
    dtype = match[0].upper()+" (name)" if match else "Unknown"
    if path.suffix.lower()==".safetensors":
        try:
            data,meta,sizes = read_header(path)
            found,source = identify(data,meta)
            dtype = sizes.most_common(1)[0][0]
            if len(sizes)>1:
                dtype += " + mixed"
            if match and match[0].upper() not in " ".join(sizes):
                warnings.append("Filename precision differs from stored tensor types.")
            if any("lora_up." in k or "lora_A." in k for k in data):
                warnings.append("Possible LoRA. Verify that this file contains full diffusion weights.")
        except (ValueError,KeyError,TypeError,IndexError,RecursionError):
            warnings.append("Invalid, incomplete or oversized header. Check the file before loading.")
    else:
        warnings.append("Header inspection is available for safetensors only.")
    if (found,guess) in {("FLUX.2","FLUX.2 Klein 9B"),("FLUX.2","FLUX.2 Klein 4B"),("Wan","Wan 2.1"),("Wan","Wan 2.2")}:
        found,source=guess,source+" · variant from name"
    if found and guess and found!=guess:
        warnings.append("The filename suggests "+guess+". Verify the model card.")
    if not found:
        found,source=guess or "Unknown","Filename estimate" if guess else "No signature"
        warnings.append("Architecture unconfirmed. Native loading determines support.")
    suggestions=[]
    if found in FAMILIES:
        pattern,label,encoders=FAMILIES[found]
        for group,title,items in (("vae","VAE",[(label,pattern)]),("text_encoders","Text",encoders)):
            names=folder_paths.get_filename_list(group)
            for label,pattern in items:
                hits=[n for n in names if re.search(pattern,simple(Path(n).stem))]
                suggestions.append([title,label,hits[:3]])
                if not hits:
                    warnings.append("No filename match for "+label+".")
    return dict(architecture=found,source=source,precision=dtype,suggestions=suggestions,warnings=warnings)
