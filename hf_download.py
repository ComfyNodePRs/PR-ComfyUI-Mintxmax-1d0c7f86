"""Opt-in public Hugging Face downloads. No tokens or paths in workflows."""
import asyncio
import hmac
import os
import re
import shutil
import tempfile
from pathlib import Path
from urllib.parse import urlsplit, quote, unquote

import aiohttp
from aiohttp import web
import folder_paths
from .model_browser import routes
from .model_info import read_header
from .model_safety import check_url, redirect, destination

KEY = Path.home()/".mintxmax-download-key"
MAX = 100*1024**3
RESERVE = 2*1024**3
job = None
status = {"state":"idle"}


def authorize(request):
    try:
        key=KEY.read_bytes().strip()
    except OSError:
        key=b""
    if len(key)<24 or not hmac.compare_digest(key,request.headers.get("X-Mintxmax-Key","").encode()):
        raise web.HTTPForbidden(text="Downloads require your local Mintxmax key. See setup instructions.")


def parse_url(value):
    url=urlsplit(check_url(value.strip()))
    parts=unquote(url.path).strip("/").split("/")
    if (url.query not in ("", "download=true", "download=1") or re.fullmatch(r"(?i)(con|prn|aux|nul|com[1-9]|lpt[1-9])", parts[-1].split(".")[0].rstrip()) or
        url.scheme!="https" or url.netloc!="huggingface.co" or len(parts)<5 or
        parts[2] not in ("resolve","blob") or not parts[-1].lower().endswith(".safetensors")
        or any(not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_. +()-]{0,199}",p) for p in parts)):
        raise ValueError("Use a public huggingface.co/owner/repo/resolve/main/file.safetensors URL.")
    parts[2]="resolve"
    return "https://huggingface.co/"+quote("/".join(parts)),parts[-1]


def validate(path):
    read_header(path)
    from safetensors import safe_open
    with safe_open(str(path),framework="np") as f:
        if not f.keys():
            raise ValueError("No tensors in file.")


async def transfer(url,target):
    temp=None
    try:
        timeout=aiohttp.ClientTimeout(total=None,sock_connect=30,sock_read=120)
        async with aiohttp.ClientSession(timeout=timeout,auto_decompress=False) as session:
            for _ in range(6):
                check_url(url)
                async with session.get(url,allow_redirects=False,headers={"Accept-Encoding":"identity"}) as response:
                    if response.status in (301,302,303,307,308):
                        url=redirect(url,response.headers.get("Location",""))
                        continue
                    if response.status!=200:
                        raise ValueError("Hugging Face returned HTTP "+str(response.status)+". Public files only.")
                    total=response.content_length
                    if not total or total>MAX or total+RESERVE>shutil.disk_usage(target.parent).free:
                        raise ValueError("Unknown length, over 100 GiB, or insufficient disk space.")
                    status["total"]=total
                    if destination(folder_paths.models_dir, "diffusion_models", target.name) != target:
                        raise ValueError("Model directory changed.")
                    with tempfile.NamedTemporaryFile(dir=target.parent,prefix=".mx-",suffix=".part",delete=False) as f:
                        temp=Path(f.name)
                        async for chunk in response.content.iter_chunked(1024**2):
                            if status["done"]+len(chunk)>total:
                                raise ValueError("Invalid response size.")
                            await asyncio.to_thread(f.write,chunk)
                            status["done"]+=len(chunk)
                    if status["done"]!=total:
                        raise ValueError("Incomplete download.")
                    status["state"]="checking"
                    await asyncio.to_thread(validate,temp)
                    if destination(folder_paths.models_dir, "diffusion_models", target.name) != target:
                        raise ValueError("Model directory changed.")
                    os.link(temp,target)
                    status["state"]="complete"
                    return
            raise ValueError("Too many redirects.")
    except asyncio.CancelledError:
        status["state"]="cancelled"
    except Exception as exc:
        status.update(state="failed",error=str(exc) if type(exc) is ValueError and len(str(exc))<110 else "Download or safetensors validation failed.")
    finally:
        if temp:
            temp.unlink(missing_ok=True)


@routes.post("/mintxmax/hf")
async def download(request):
    global job
    authorize(request)
    try:
        payload=await request.json()
        if not isinstance(payload,dict):
            raise ValueError("Invalid request.")
        if payload.get("cancel") is True:
            if job and not job.done():
                job.cancel()
            return web.json_response(status)
        url,name=parse_url(str(payload.get("url","")))
    except (TypeError,ValueError) as e:
        raise web.HTTPBadRequest(text=str(e)[:160])
    if job and not job.done():
        raise web.HTTPConflict(text="A download is already running.")
    try:
        target = destination(folder_paths.models_dir, "diffusion_models", name)
        target.parent.mkdir(exist_ok=True, parents=True)
    except (OSError, RuntimeError, ValueError):
        raise web.HTTPBadRequest(text="Unavailable diffusion model directory.")
    if target.exists() or target.is_symlink() or name in folder_paths.get_filename_list("diffusion_models"):
        raise web.HTTPConflict(text="Model already exists. Existing files are never replaced.")
    status.clear()
    status.update(state="downloading",name=name,done=0,total=0)
    job=asyncio.create_task(transfer(url,target))
    return web.json_response(status)


@routes.get("/mintxmax/hf")
async def progress(request):
    authorize(request)
    return web.json_response(status,headers={"Cache-Control":"no-store"})
