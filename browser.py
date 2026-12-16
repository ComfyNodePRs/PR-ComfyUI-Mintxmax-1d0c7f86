"""Read-only library endpoints. Uploads go through ComfyUI's own handler."""
import asyncio
import os
from io import BytesIO
from pathlib import Path

from aiohttp import web
from PIL import Image, ImageOps
from server import PromptServer

from .load_image import FORMATS, SUFFIXES, root, source

routes = PromptServer.instance.routes
slots = asyncio.Semaphore(3)


def catalog():
    base = root()
    rows = []
    for directory, dirs, files in os.walk(base):
        dirs[:] = [d for d in dirs if not d.startswith(".")]
        for name in files:
            if name.startswith(".") or Path(name).suffix.lower() not in SUFFIXES:
                continue
            path = Path(directory) / name
            try:
                if path.is_symlink() or not path.is_file():
                    continue
                stat = path.stat()
                rows.append([path.relative_to(base).as_posix(), str(stat.st_mtime_ns)])
            except OSError:
                continue
    return sorted(rows, key=lambda row: row[0].casefold())


@routes.get("/mintxmax/images")
async def images(request):
    return web.json_response(await asyncio.to_thread(catalog), headers={"Cache-Control": "no-store"})


def render(name, large):
    path = source(name)
    with Image.open(path, formats=FORMATS) as im:
        width, height = im.size
        if im.getexif().get(274) in (5, 6, 7, 8):
            width, height = height, width
        edge = 1600 if large else 192
        im.thumbnail((edge, edge), Image.Resampling.LANCZOS)
        display = ImageOps.exif_transpose(im).convert("RGBA")
        buf = BytesIO()
        display.save(buf, "PNG")
        return buf.getvalue(), width, height


@routes.get("/mintxmax/preview")
async def preview(request):
    try:
        async with slots:
            data, w, h = await asyncio.to_thread(
                render, request.query.get("name"), request.query.get("large") == "1"
            )
    except (ValueError, RuntimeError, OSError, SyntaxError, Image.DecompressionBombError):
        raise web.HTTPNotFound(text="Image unavailable or unreadable.")
    return web.Response(body=data, content_type="image/png", headers={
        "X-Mint-Size": f"{w}x{h}", "Cache-Control": "private, max-age=300"
    })
