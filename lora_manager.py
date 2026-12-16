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
        raise ValueError("Unsupported Mintxmax LoRA stack.")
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


class MintxmaxLoRAManager:
    CATEGORY="Mintxmax"
    FUNCTION="apply_stack"
    RETURN_TYPES=("MODEL","CLIP","STRING")
    RETURN_NAMES=("MODEL","CLIP","triggers")
    DESCRIPTION="Apply LoRAs in order. Connect CLIP if needed. Right-click a row to move, duplicate or remove it. Missing files are skipped."
    SEARCH_ALIASES=["LoRA loader","adapter stack","Mintxmax LoRA"]

    def __init__(self):
        self.cache={}

    @classmethod
    def INPUT_TYPES(cls):
        return {"required":{"model":("MODEL",),"stack":("MINTXMAX_LORAS",{})},
                "optional":{"clip":("CLIP",)}}

    @classmethod
    def IS_CHANGED(cls,stack,model=None,clip=None):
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

    def apply_stack(self,model,stack,clip=None):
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
            try:
                path=lib.resolve(row["name"],names)
                plan.append((row,sm,sc,lib.key(path)))
            except (FileNotFoundError, ValueError) as error:
                logging.warning("Mintxmax: skipping LoRA %s (%s)", row["name"], error)
        active={entry[-1] for entry in plan}
        self.cache={k:v for k,v in self.cache.items() if k in active and mode!="none"}
        if mode=="last" and len(self.cache)>1:
            self.cache.clear()
        triggers=[]
        for row,sm,sc,filekey in plan:
            path=filekey[0]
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
            # Native conversion may rename keys in place. Preserve the cached dictionary.
            new_m,new_c=comfy.sd.load_lora_for_models(m,c,dict(weights),sm,sc,lora_metadata=extra)
            if m is not None:
                model=new_m
            if c is not None:
                clip=new_c
            if row.get("trigger",True):
                if row.get("auto",True):
                    excluded = row.get("excluded", [])
                    if not isinstance(excluded, list):
                        raise ValueError("Expected a list of excluded trigger words.")
                    excluded = {str(w).casefold() for w in excluded}
                    triggers.extend(w for w in lib.inspect(path)["words"] if w.casefold() not in excluded)
                triggers.extend(lib.words(row.get("words","")))
            del weights,extra
        separator={"comma":", ","line":"\n","space":" "}.get(state.get("separator","comma"),", ")
        triggers=lib.unique(triggers)
        return model,clip,separator.join(triggers)
