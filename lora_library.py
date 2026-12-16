"""Local LoRA discovery. The only remote operation is an explicit hash lookup."""
import asyncio
import hashlib
import json
import re
from functools import lru_cache
from io import BytesIO
from pathlib import Path
from urllib.parse import unquote

import aiohttp
from aiohttp import web
from PIL import Image, ImageOps
import folder_paths
from server import PromptServer
from .model_browser import sidecar
from .model_info import read_header, family, simple

routes = PromptServer.instance.routes
slots = asyncio.Semaphore(3)
remote = asyncio.Semaphore(1)


def resolve(name, names=None):
    names = names if names is not None else set(folder_paths.get_filename_list("loras"))
    if not isinstance(name,str) or not name:
        raise ValueError("Choose a LoRA.")
    if name not in names:
        matches = [n for n in names if unquote(n)==unquote(name)]
        if len(matches)!=1:
            raise ValueError("Missing or ambiguous LoRA: "+name)
        name=matches[0]
    if Path(name).is_absolute() or ".." in Path(name).parts:
        raise ValueError("Invalid LoRA path.")
    return Path(folder_paths.get_full_path_or_raise("loras",name))


def key(path):
    st=path.stat()
    return (path,st.st_size,st.st_mtime_ns)


def companions(path):
    candidates=[path.with_suffix(".civitai.info"),Path(str(path)+".civitai.info"),
                path.with_suffix(".json"),path.with_suffix(".txt")]
    return tuple(key(p) for p in candidates if p.is_file() and not p.is_symlink() and p.stat().st_size<=2**20)


def words(value):
    if isinstance(value,str):
        value=re.split(r"[,\n]",value)
    if not isinstance(value,list):
        return []
    return [v.strip()[:256] for v in value if isinstance(v,str) and v.strip()][:64]


def unique(values):
    seen=set()
    result=[]
    for v in values:
        if v.casefold() not in seen:
            result.append(v)
            seen.add(v.casefold())
    return result


def classify(value):
    normalized=simple(value)
    if "qwen21" in normalized or "qwenimage21" in normalized:
        return "Qwen Image 2.1"
    if "sdxl" in normalized:
        return "SDXL"
    return family(value)


@lru_cache(maxsize=512)
def metadata(filekey, extra):
    path=filekey[0]
    found=[]
    label=""
    sources=[]
    warning=""
    if path.suffix.lower()==".safetensors":
        try:
            data,meta,_=read_header(path)
            if not any(any(t in k.lower() for t in ("lora","hada_","lokr","oft_","diff","dora","ia3","w_norm","glora")) for k in data):
                warning="Unrecognised adapter keys. Verify this is a LoRA."
            for k in ("ss_base_model_version","modelspec.architecture","base_model","ss_sd_model_name"):
                label=classify(str(meta.get(k,"")))
                if label:
                    break
            for k in ("modelspec.trigger_phrase","trigger_words","trainedWords","activation text","ss_trigger_words"):
                found.extend(words(meta.get(k)))
            if label or found:
                sources.append("Header")
        except (ValueError,TypeError,KeyError,IndexError,RecursionError,OverflowError):
            warning="Cannot verify this safetensors header."
    for p,_,_ in extra:
        try:
            raw=p.read_text(encoding="utf-8-sig")
            doc={"trainedWords":raw} if p.suffix==".txt" else json.loads(raw)
            if not isinstance(doc,dict):
                continue
            for k in ("trainedWords","trigger_words","triggers","activation text"):
                found.extend(words(doc.get(k)))
            label=label or classify(str(doc.get("baseModel","")))
            sources.append("Local file")
        except (OSError,ValueError,RecursionError):
            continue
    origin="Metadata" if label else "Filename estimate"
    label=label or classify(path.stem)
    return dict(family=label,source=origin if label else "Unknown",words=unique(found)[:64],
                warning=warning,word_sources=unique(sources))


def inspect(path):
    return metadata(key(path),companions(path))


def catalog():
    out=[]
    for name in folder_paths.get_filename_list("loras"):
        try:
            path=Path(folder_paths.get_full_path_or_raise("loras",name))
            image=sidecar(path)
            out.append(dict(name=name,size=path.stat().st_size,cover=str(image.stat().st_mtime_ns) if image else None,
                            family=classify(path.stem)))
        except (ValueError,OSError):
            continue
    return out


def cover(name):
    path=sidecar(resolve(name))
    if not path:
        raise FileNotFoundError()
    with Image.open(path,formats=("PNG","JPEG","WEBP")) as im:
        im.thumbnail((300,300))
        buf=BytesIO()
        ImageOps.exif_transpose(im).convert("RGBA").save(buf,"PNG")
        return buf.getvalue()


@routes.get("/mintxmax/loras")
async def list_loras(request):
    return web.json_response(await asyncio.to_thread(catalog),headers={"Cache-Control":"no-store"})


@routes.get("/mintxmax/loras/info")
async def info(request):
    try:
        async with slots:
            path=await asyncio.to_thread(resolve,request.query.get("name"))
            result=await asyncio.to_thread(inspect,path)
        return web.json_response(result,headers={"Cache-Control":"no-store"})
    except (OSError,ValueError):
        raise web.HTTPNotFound(text="LoRA unavailable.")


@routes.get("/mintxmax/loras/cover")
async def thumbnail(request):
    try:
        async with slots:
            data=await asyncio.to_thread(cover,request.query.get("name"))
        return web.Response(body=data,content_type="image/png",headers={"Cache-Control":"private, max-age=600"})
    except (OSError,ValueError,Image.DecompressionBombError):
        raise web.HTTPNotFound()


@lru_cache(maxsize=128)
def digest(filekey):
    with filekey[0].open("rb") as stream:
        return hashlib.file_digest(stream,"sha256").hexdigest()


@routes.post("/mintxmax/loras/civitai")
async def lookup(request):
    if request.headers.get("X-Mintxmax-Lookup")!="confirm":
        raise web.HTTPForbidden()
    try:
        async with remote:
            path=await asyncio.to_thread(resolve,request.query.get("name"))
            sha=await asyncio.to_thread(digest,key(path))
            url="https://civitai.com/api/v1/model-versions/by-hash/"+sha
            async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=20)) as session:
                async with session.get(url,allow_redirects=False) as res:
                    if res.status!=200:
                        raise web.HTTPBadGateway(text="Civitai HTTP "+str(res.status))
                    doc=await res.json()
                    return web.json_response(dict(words=words(doc.get("trainedWords")),
                           family=classify(str(doc.get("baseModel","")))))
    except (ValueError,OSError,TimeoutError,aiohttp.ClientError,AttributeError):
        raise web.HTTPBadGateway(text="Lookup unavailable. Try local trigger words.")
