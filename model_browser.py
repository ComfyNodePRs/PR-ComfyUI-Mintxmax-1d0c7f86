import asyncio
from io import BytesIO
from pathlib import Path

from aiohttp import web
from PIL import Image, ImageOps
from server import PromptServer
import folder_paths

from .diffusion import GROUP, RECENT, LOCK, PREFERRED, model_path
from .model_info import inspect_model

routes = PromptServer.instance.routes
limit = asyncio.Semaphore(3)


def sidecar(path):
    for stem in (path.stem+".preview",path.stem,path.name):
        for ext in (".png",".webp",".jpg",".jpeg"):
            candidate=path.with_name(stem+ext)
            if candidate.is_file() and not candidate.is_symlink():
                return candidate


def library():
    rows=[]
    for name in folder_paths.get_filename_list(GROUP):
        try:
            p=Path(folder_paths.get_full_path_or_raise(GROUP,name))
            info=p.stat()
            cover=sidecar(p)
            rows.append(dict(name=name,size=info.st_size,cover=str(cover.stat().st_mtime_ns) if cover else None))
        except (ValueError,OSError):
            continue
    with LOCK:
        recent=list(RECENT)
    return dict(models=rows,recent=recent,preferred=PREFERRED)


@routes.get("/mintxmax/models")
async def models(request):
    return web.json_response(await asyncio.to_thread(library),headers={"Cache-Control":"no-store"})


def thumbnail(name):
    path=sidecar(model_path(name))
    if not path:
        raise FileNotFoundError
    with Image.open(path,formats=("PNG","JPEG","WEBP")) as image:
        image.thumbnail((224,224))
        buffer=BytesIO()
        ImageOps.exif_transpose(image).convert("RGBA").save(buffer,"PNG")
        return buffer.getvalue()


@routes.get("/mintxmax/models/cover")
async def cover(request):
    try:
        async with limit:
            blob=await asyncio.to_thread(thumbnail,request.query.get("name"))
        return web.Response(body=blob,content_type="image/png",headers={"Cache-Control":"private, max-age=600"})
    except (OSError,ValueError,Image.DecompressionBombError):
        raise web.HTTPNotFound()


@routes.get("/mintxmax/models/info")
async def details(request):
    try:
        async with limit:
            path=await asyncio.to_thread(model_path,request.query.get("name"))
            result=await asyncio.to_thread(inspect_model,path)
        return web.json_response(result,headers={"Cache-Control":"no-store"})
    except (ValueError,OSError):
        raise web.HTTPNotFound()
