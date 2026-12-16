"""VAE library, header inspection and model-aware selection."""
import asyncio
import re
from functools import lru_cache
from pathlib import Path

import folder_paths
from aiohttp import web
from server import PromptServer
from .model_info import read_header, family, simple

AUTO = "@auto"
QWEN = "Qwen Image 2.1"
DEFAULT = "qwen_image_2.1_vae_bf16.safetensors"
LOADERS = {"UNETLoader", "MintxmaxLoadDiffusionModel"}
FORMATS = {"QwenImage21": QWEN, "SD15":"SD 1.x", "SDXL":"SDXL", "Flux":"FLUX.1",
           "Flux2":"FLUX.2", "SD3":"SD3", "Wan21":"Wan 2.1", "Wan22":"Wan 2.2"}
CHANNELS = {QWEN:64, "SD 1.x":4, "SDXL":4, "FLUX.1":16, "FLUX.2":128,
            "SD3":16, "Wan 2.1":16, "Wan 2.2":48, "Qwen Image":16}
TAES = {"taesd":"SD 1.x","taesdxl":"SDXL","taesd3":"SD3","taef1":"FLUX.1",
        "taef2":"FLUX.2","taeqi2_1":QWEN}
routes = PromptServer.instance.routes


def identify(name):
    key = simple(Path(name).stem)
    if key in ("ae","fluxae","fluxvae"):
        return "FLUX.1"
    if key.startswith("sd3"):
        return "SD3"
    if "vaeftmse" in key:
        return "SD 1.x"
    label = family(Path(name).stem)
    return "FLUX.2" if label.startswith("FLUX.2") else label


def target_for(model=None, prompt=None):
    if model is not None:
        latent = model.model.latent_format
        return FORMATS.get(type(latent).__name__, ""), getattr(latent,"latent_channels",None), "Connected MODEL"
    names = [n.get("inputs",{}).get("unet_name") for n in (prompt or {}).values()
             if isinstance(n,dict) and n.get("class_type") in LOADERS]
    if not names:
        return QWEN,64,"Qwen workflow default"
    if len(names)!=1 or not isinstance(names[0],str):
        return "",None,"Ambiguous model"
    label = identify(names[0])
    return label,CHANNELS.get(label),"Model filename"


def files():
    from nodes import VAELoader
    choices = VAELoader.INPUT_TYPES()["required"]["vae_name"][0]
    approx = folder_paths.get_filename_list("vae_approx")
    result = {}
    for name in choices:
        if not name or Path(name).is_absolute() or ".." in Path(name).parts:
            continue
        try:
            if name=="pixel_space":
                paths=()
            elif name in getattr(VAELoader,"image_taes",()):
                paths=tuple(Path(folder_paths.get_full_path_or_raise("vae_approx",next(
                    f for f in approx if f.startswith(name+"_"+part+".")))) for part in ("encoder","decoder"))
            else:
                group="vae_approx" if str(Path(name).with_suffix("")) in getattr(VAELoader,"video_taes",()) else "vae"
                paths=(Path(folder_paths.get_full_path_or_raise(group,name)),)
            result[name]=tuple((p,s.st_size,s.st_mtime_ns) for p in paths for s in [p.stat()])
        except (ValueError,OSError,StopIteration,RuntimeError):
            continue
    return result


@lru_cache(maxsize=256)
def describe(name, parts):
    size = sum(s for _,s,_ in parts)
    kind = TAES.get(name,identify(name))
    source = "Native approximation" if name in TAES else "Filename estimate" if kind else "Unknown"
    precision = set()
    warning = ""
    invalid = False
    channels = None
    for path,_,_ in parts:
        if path.suffix.lower()!=".safetensors":
            hint=re.search(r"bf16|fp16|fp32|fp8|int8",path.name,re.I)
            precision.add(hint[0].upper()+" (name)" if hint else "Unknown")
            continue
        try:
            data,meta,types=read_header(path)
            precision.add(types.most_common(1)[0][0]+(" + mixed" if len(types)>1 else ""))
            if len(parts)>1:
                continue
            head=data.get("decoder.head.2.weight",{}).get("shape",[])
            if "decoder.middle.0.residual.0.gamma" in data and len(head)==5:
                newer="decoder.upsamples.0.upsamples.0.residual.2.weight" in data
                detected=(QWEN if head[2]==1 else "Wan 2.2") if newer else "Wan 2.1"
                if kind=="Qwen Image" and detected=="Wan 2.1":
                    detected=kind
                if kind and kind!=detected:
                    warning="Filename and tensor signature disagree. Check the model card."
                kind,source=detected,"Tensor signature"
                channels=CHANNELS[kind]
            elif "decoder.conv_in.weight" in data:
                shape=data["decoder.conv_in.weight"]["shape"]
                if len(shape)==4 and shape[1] in (4,16) and "bn.running_mean" not in data:
                    channels=shape[1]
            elif any(k.startswith(("model.diffusion_model.","transformer_blocks.","model.visual.","lora_unet_")) for k in data) and not any("decoder." in k for k in data):
                invalid=True
                warning="These look like non-VAE weights."
            if not kind:
                kind=identify(str(meta.get("modelspec.architecture","")))
                if kind:
                    source="File metadata"
        except (ValueError,KeyError,TypeError,IndexError,RecursionError,OverflowError,OSError):
            invalid=True
            warning="Unreadable or incomplete safetensors header."
    if not parts:
        kind,source="Pixel space","Native pass-through"
    return dict(name=name,size=size,kind=kind,source=source,precision=" / ".join(sorted(precision)) or "N/A",
                channels=channels,invalid=invalid,warning=warning,approx=name in TAES)


def choose(rows, target):
    label,expected,_=target
    if not label:
        return None
    eligible=[r for r in rows if r["kind"]==label and not r["invalid"] and not r["approx"]
              and not r["warning"] and (not expected or r["channels"] in (None,expected))]
    if not eligible:
        return None
    def score(r):
        return (r["source"]=="Tensor signature",Path(r["name"]).name==DEFAULT,
                r["source"]=="File metadata")
    best=max(map(score,eligible))
    top=[r for r in eligible if score(r)==best]
    return top[0] if len(top)==1 else None


def select(name,model=None,prompt=None):
    library=files()
    target=target_for(model,prompt)
    if name==AUTO:
        row=choose([describe(k,p) for k,p in library.items()],target)
        if not row:
            raise ValueError("No unique matching VAE. Select a VAE manually or connect MODEL.")
    elif isinstance(name,str) and name in library:
        row=describe(name,library[name])
    else:
        raise ValueError("Saved VAE unavailable. Refresh and select an installed VAE.")
    if row["invalid"]:
        raise ValueError(row["warning"])
    if (model is not None or name==AUTO) and target[1] and row["channels"] and target[1]!=row["channels"]:
        raise ValueError(f"VAE has {row['channels']} latent channels. Model needs {target[1]}.")
    return row["name"],target


class MintxmaxLoadVAE:
    CATEGORY="Mintxmax"
    RETURN_TYPES=("VAE",)
    FUNCTION="load_vae"
    SEARCH_ALIASES=["VAELoader","Mintxmax VAE"]
    DESCRIPTION="Choose a VAE or use Auto. Connect MODEL for latent checks. With no model hint, Auto looks for Qwen Image 2.1."

    @classmethod
    def INPUT_TYPES(cls):
        return {"required":{"vae_name":("MINTXMAX_VAE",{})},
                "optional":{"model":("MODEL",)}, "hidden":{"prompt":"PROMPT"}}

    @classmethod
    def IS_CHANGED(cls,vae_name,model=None,prompt=None):
        library=files()
        names=sorted(library) if vae_name==AUTO else [vae_name]
        return (vae_name,target_for(prompt=prompt),tuple((n,tuple((s,t) for _,s,t in library.get(n,()))) for n in names))

    def load_vae(self,vae_name=AUTO,model=None,prompt=None):
        from nodes import VAELoader
        name,target=select(vae_name,model,prompt)
        result=VAELoader().load_vae(name)
        actual=getattr(result[0],"latent_channels",None)
        if model is not None or vae_name==AUTO:
            if target[1] and actual and target[1]!=actual:
                raise ValueError(f"{name} outputs {actual} latent channels. Expected {target[1]}.")
            if model is not None:
                dims=getattr(model.model.latent_format,"latent_dimensions",None)
                actual_dims=getattr(result[0],"latent_dim",None)
                if dims and actual_dims and dims!=actual_dims:
                    raise ValueError(f"{name} has {actual_dims} latent dimensions. Expected {dims}.")
        return result


def catalog(names):
    prompt={i:{"class_type":"UNETLoader","inputs":{"unet_name":name}} for i,name in enumerate(names)}
    target=target_for(prompt=prompt)
    rows=[describe(k,p) for k,p in files().items()]
    best=choose(rows,target)
    return dict(rows=rows,target=target,match=best["name"] if best else None)


@routes.get("/mintxmax/vaes")
async def list_vaes(request):
    names=request.query.getall("model",[])[:2]
    return web.json_response(await asyncio.to_thread(catalog,names),headers={"Cache-Control":"no-store"})
