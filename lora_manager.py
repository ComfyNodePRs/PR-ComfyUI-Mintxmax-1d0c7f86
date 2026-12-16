"""Sequential native adapter application with a per-node CPU weight cache."""
import json
import logging
import math
import folder_paths
from . import lora_library as lib

MAX_ROWS=64


def parse(stack):
    if not isinstance(stack,str) or len(stack)>2**20:
        raise ValueError("Invalid LoRA stack.")
    state=json.loads(stack)
    if not isinstance(state,dict) or state.get("version")!=1:
        raise ValueError("Unsupported Mintxmax LoRA preset.")
    rows=state.get("rows")
    if not isinstance(rows,list) or len(rows)>MAX_ROWS:
        raise ValueError("Choose up to 64 LoRAs.")
    if state.get("cache","last") not in ("none","last","all"):
        raise ValueError("Unsupported cache setting.")
    for row in rows:
        if not isinstance(row,dict) or not isinstance(row.get("name"),str) or not row["name"]:
            raise ValueError("Invalid LoRA entry.")
        for field in ("model","clip"):
            value=row.get(field)
            if type(value) not in (float,int) or not -100<=value<=100 or not math.isfinite(value):
                raise ValueError("Strengths must be numbers between -100 and 100.")
        if not isinstance(row.get("words",""),str) or len(row.get("words",""))>16384:
            raise ValueError("Invalid trigger text.")
        for flag in ("enabled","trigger","auto"):
            if not isinstance(row.get(flag,True),bool):
                raise ValueError("Invalid row switch.")
    return state


def patches(model,clip):
    containers=[m for m in (model,getattr(clip,"patcher",None)) if m is not None]
    if containers and all(isinstance(getattr(m,"patches",None),dict) for m in containers):
        return sum(len(p) for m in containers for p in m.patches.values() if isinstance(p,(list,tuple)))
    return None


def model_family(model):
    base=getattr(model,"model",None)
    latent=getattr(base,"latent_format",None)
    return {"QwenImage21":"Qwen Image 2.1","Flux":"FLUX.1","Flux2":"FLUX.2",
            "SDXL":"SDXL","SD15":"SD 1.x"}.get(type(latent).__name__,"")


class MintxmaxLoRAManager:
    CATEGORY="Mintxmax"
    FUNCTION="apply_stack"
    RETURN_TYPES=("MODEL","CLIP","STRING","STRING")
    RETURN_NAMES=("MODEL","CLIP","triggers","prompt")
    DESCRIPTION="Apply LoRAs in order. Connect the optional prompt and route the prompt output to a text encoder to insert trigger words."
    SEARCH_ALIASES=["LoRA loader","adapter stack","Mintxmax LoRA"]

    def __init__(self):
        self.cache={}

    @classmethod
    def INPUT_TYPES(cls):
        return {"required":{"model":("MODEL",),"stack":("MINTXMAX_LORAS",{})},
                "optional":{"clip":("CLIP",),"prompt":("STRING",{"forceInput":True})}}

    @classmethod
    def IS_CHANGED(cls,stack,model=None,clip=None,prompt=None):
        names=set(folder_paths.get_filename_list("loras"))
        stamps=[]
        for row in parse(stack)["rows"]:
            if not row.get("enabled",True):
                continue
            try:
                path=lib.resolve(row["name"],names)
                stamps.append([(str(p),s,t) for p,s,t in (lib.key(path),*lib.companions(path))])
            except (OSError,ValueError):
                stamps.append("missing")
        return json.dumps(stamps)

    def apply_stack(self,model,stack,clip=None,prompt=None):
        import comfy.sd
        import comfy.utils
        state=parse(stack)
        mode=state.get("cache","last")
        names=set(folder_paths.get_filename_list("loras"))
        plan=[]
        for row in state["rows"]:
            sm=row["model"]
            sc=row["clip"] if clip is not None else 0
            if not row.get("enabled",True) or (sm==0 and sc==0):
                continue
            path=lib.resolve(row["name"],names)
            plan.append((row,sm,sc,lib.key(path)))
        active={entry[-1] for entry in plan}
        self.cache={k:v for k,v in self.cache.items() if k in active and mode!="none"}
        if mode=="last" and len(self.cache)>1:
            self.cache.clear()
        triggers=[]
        for row,sm,sc,filekey in plan:
            path=filekey[0]
            meta=lib.inspect(path)
            expected=model_family(model)
            if expected and meta["family"] and not meta["family"].startswith(expected):
                logging.warning("Mintxmax: %s suggests %s, model is %s. Verify pairing.",path.name,meta["family"],expected)
            if filekey not in self.cache:
                if mode=="last":
                    self.cache.clear()
                weights,extra=comfy.utils.load_torch_file(str(path),safe_load=True,return_metadata=True)
                if mode!="none":
                    self.cache[filekey]=(weights,extra)
            else:
                weights,extra=self.cache[filekey]
            m=model if sm!=0 else None
            c=clip if sc!=0 else None
            before=patches(m,c)
            # Native conversion may rename keys in place. Preserve the cached dictionary.
            new_m,new_c=comfy.sd.load_lora_for_models(m,c,dict(weights),sm,sc,lora_metadata=extra)
            after=patches(new_m,new_c)
            if before is not None and after is not None and after<=before:
                raise ValueError(f"{path.name}: no matching adapter patches. Check base model and CLIP connection.")
            if m is not None:
                model=new_m
            if c is not None:
                clip=new_c
            if row.get("trigger",True):
                if row.get("auto",True):
                    triggers.extend(meta["words"])
                triggers.extend(lib.words(row.get("words","")))
            del weights,extra
        separator={"comma":", ","line":"\n","space":" "}.get(state.get("separator","comma"),", ")
        triggers=lib.unique(triggers)
        raw=separator.join(triggers)
        text=prompt or ""
        if state.get("insert",True):
            existing={x.casefold() for x in lib.words(text)}
            addition=separator.join(t for t in triggers if t.casefold() not in existing)
            if addition:
                pair=[addition,text] if state.get("position")=="before" else [text,addition]
                text=separator.join(x for x in pair if x)
        return model,clip,raw,text
