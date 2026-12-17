"""Manual product label projection. Normalized coordinates are independent of preview size."""
import asyncio
import json
import secrets
from collections import OrderedDict
from io import BytesIO
from threading import Lock

import numpy as np
import torch
from aiohttp import web
from PIL import Image
from server import PromptServer


def parse_settings(raw):
    s = json.loads(raw) if isinstance(raw, str) else raw
    if not isinstance(s, dict):
        raise ValueError("Invalid restore settings.")
    for k, lo, hi in (("curve", 0, 1), ("bow", -.3, .3), ("taper", -.4, .4),
                      ("light", 0, 1), ("shine", 0, 1), ("feather", 0, .2)):
        if not lo <= float(s.get(k, 0)) <= hi:
            raise ValueError("Invalid " + k)
    return s


def points(values, count):
    a = np.asarray(values, dtype=np.float64)
    if a.shape != (count, 2) or not ((a >= 0) & (a <= 1)).all():
        raise ValueError("Place all label handles inside the image.")
    return a


def quad(q):
    # Clockwise top left, top right, bottom right, bottom left.
    edge = np.roll(q, -1, axis=0) - q
    following = np.roll(edge, -1, axis=0)
    if (edge[:, 0]*following[:, 1] - edge[:, 1]*following[:, 0] < 1e-7).any():
        raise ValueError("Keep corners clockwise and avoid crossing the label edges.")
    rows = []
    for u, v in ((0, 0), (1, 0), (1, 1), (0, 1)):
        x, y = q[len(rows)//2]
        rows.extend([[u, v, 1, 0, 0, 0, -u*x, -v*x], [0, 0, 0, u, v, 1, -u*y, -v*y]])
    return np.append(np.linalg.solve(rows, q.flatten()), 1).reshape(3, 3)


def project(m, x, y):
    d = m[2, 0]*x + m[2, 1]*y + m[2, 2]
    d = np.where(abs(d) < 1e-10, 1e-10, d)
    return tuple((r[0]*x + r[1]*y + r[2])/d for r in m[:2])


def mesh_uv(grid, x, y):
    # Invert four bilinear patches. Adjacent patches share linear boundaries.
    U = np.full(np.broadcast_shapes(x.shape, y.shape), -2., dtype=np.float32)
    V = U.copy()
    for i in (0, 1, 3, 4):
        q = grid[[i, i+1, i+4, i+3]]
        quad(q)
        a, b, c, d = q[0], q[1]-q[0], q[3]-q[0], q[2]-q[1]-q[3]+q[0]
        inside = ((x >= q[:, 0].min()) & (x <= q[:, 0].max()) &
                  (y >= q[:, 1].min()) & (y <= q[:, 1].max()))
        iy, ix = np.nonzero(inside)
        px, py = x[0, ix]-a[0], y[iy, 0]-a[1]
        u, v = .5, .5
        for _ in range(8):
            dx = b[0]*u + c[0]*v + d[0]*u*v - px
            dy = b[1]*u + c[1]*v + d[1]*u*v - py
            bx, by = (b[0]+d[0]*v, b[1]+d[1]*v)
            cx, cy = c[0]+d[0]*u, c[1]+d[1]*u
            det = np.maximum(bx*cy-by*cx, 1e-10)
            u = np.clip(u-(dx*cy-dy*cx)/det, -.01, 1.01)
            v = np.clip(v-(dy*bx-dx*by)/det, -.01, 1.01)
        ok = (u >= -1e-6) & (u <= 1.000001) & (v >= -1e-6) & (v <= 1.000001)
        U[iy[ok], ix[ok]] = (i % 3 + u[ok])/2
        V[iy[ok], ix[ok]] = (i // 3 + v[ok])/2
    return U, V


def render(photo, source, s, protect=None):
    from scipy.ndimage import gaussian_filter, map_coordinates
    h, w = photo.shape[:2]
    out = photo.copy()
    mask = np.zeros((h, w), np.float32)
    layer = np.zeros((h, w, 3), np.float32)
    if not s.get("enabled"):
        return out, mask, layer
    src = quad(points(s["source"], 4))
    mesh = bool(s.get("mesh"))
    dst = points(s["target"], 9 if mesh else 4)
    left, top = np.floor(dst.min(0)*[w, h]).astype(int)
    right, bottom = np.ceil(dst.max(0)*[w, h]).astype(int)
    if min(right-left, bottom-top) < 2:
        raise ValueError("Target area is too small.")
    box = np.s_[top:bottom, left:right]
    x = (np.arange(left, right)[None, :] + .5)/w
    y = (np.arange(top, bottom)[:, None] + .5)/h
    if mesh:
        u, v = mesh_uv(dst, x, y)
    else:
        u, v = project(np.linalg.inv(quad(dst)), x, y)
    edge = np.minimum.reduce([u, v, 1-u, 1-v])
    mode = s.get("surface", "Flat")
    if mode in ("Cylinder", "Tapered"):
        if mode == "Tapered":
            taper = float(s.get("taper", 0))
            u = .5+(u-.5)/np.maximum(.5, 1-abs(taper)*np.clip(v if taper>0 else 1-v, 0, 1))
        v = v-float(s.get("bow", 0))*4*u*(1-u)
        angle = float(s.get("curve", 0))*1.5
        edge = np.minimum.reduce([edge, u, v, 1-u, 1-v])
        if angle > .001:
            u = .5+.5*np.arcsin(np.clip((2*u-1)*np.sin(angle), -1, 1))/angle
    feather = float(s.get("feather", 0))
    alpha = np.clip(edge/feather, 0, 1) if feather else (edge >= -1e-7).astype(float)
    sx, sy = project(src, np.clip(u, 0, 1), np.clip(v, 0, 1))
    coords = [sy*source.shape[0]-.5, sx*source.shape[1]-.5]
    def sample(channel):
        return map_coordinates(channel, coords, order=1, mode="nearest")
    if source.shape[-1] == 4:
        a = sample(source[..., 3])
        alpha *= a
        rgb = np.stack([sample(source[..., i]*source[..., 3]) for i in range(3)], -1)
        rgb /= np.maximum(a[..., None], 1e-6)
    else:
        rgb = np.stack([sample(source[..., i]) for i in range(3)], -1)
    if protect is not None:
        alpha *= 1-np.clip(protect[box], 0, 1)
    original = photo[box][..., :3]
    light, shine = float(s.get("light", 0)), float(s.get("shine", 0))
    if light or shine:
        # Estimate broad illumination without transferring sharp generated lettering.
        sigma = max(1., min(alpha.shape)*.075)
        luma = original @ np.array([.2126, .7152, .0722], np.float32)
        field = gaussian_filter(luma, sigma)
        median = np.median(field[edge >= 0]) if (edge >= 0).any() else .5
        gain = np.clip((field+.04)/(median+.04), .45, 1.6)
        rgb *= 1+light*(gain[..., None]-1)
        rgb += (1-rgb)*shine*np.clip((field[..., None]-median)/max(.2, 1-median), 0, 1)
    mask[box] = alpha
    layer[box] = np.where(alpha[..., None]>0, np.clip(rgb, 0, 1), 0)
    out[box][..., :3] = original + mask[box][..., None]*(layer[box]-original)
    return out, mask, layer


# Only small, session-local previews are exposed to the editor. No file paths.
_cache = OrderedDict()
_lock = Lock()
_gate = asyncio.Semaphore(2)


def preview(a):
    im = Image.fromarray(np.rint(np.clip(a, 0, 1)*255).astype(np.uint8))
    im.thumbnail((1200, 1200), Image.Resampling.LANCZOS)
    return im


def editor_png(token, kind, raw):
    with _lock:
        pair = _cache.get(token)
    if pair is None:
        raise ValueError("Preview expired. Click Refresh and queue again.")
    photo, src, protect = pair
    if kind == "result":
        args = [np.asarray(im, dtype=np.float32)/255 if im is not None else None for im in pair]
        result = render(args[0], args[1], parse_settings(raw), args[2])[0]
        im = preview(result)
    else:
        im = src if kind == "source" else photo
    buf = BytesIO()
    im.save(buf, "PNG", compress_level=2)
    return buf.getvalue()


@PromptServer.instance.routes.post("/mintxmax/product/preview")
async def editor(request):
    try:
        payload = await request.json()
        async with _gate:
            data = await asyncio.to_thread(editor_png, payload["token"], payload["kind"], payload.get("settings", {}))
        return web.Response(body=data, content_type="image/png", headers={"Cache-Control":"no-store"})
    except (KeyError, ValueError, TypeError, np.linalg.LinAlgError) as exc:
        return web.Response(status=400, text=str(exc))


class MintxmaxProductIdentityRestore:
    CATEGORY = "Mintxmax"
    FUNCTION = "restore"
    RETURN_TYPES = ("IMAGE", "MASK", "IMAGE")
    RETURN_NAMES = ("image", "mask", "label")
    DESCRIPTION = "Place real label pixels on a generated product. Queue once, open the editor, align and queue again."

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"photo": ("IMAGE",), "product": ("IMAGE",), "settings": ("MINTXMAX_RESTORE", {})},
                "optional": {"artwork": ("IMAGE",), "artwork_mask": ("MASK",), "protect": ("MASK",)}}

    def restore(self, photo, product, settings, artwork=None, artwork_mask=None, protect=None):
        state = parse_settings(settings)
        source = artwork if artwork is not None else product
        def frame(t, i):
            if len(t) not in (1, len(photo)):
                raise ValueError("Supply one shared reference or one per output frame.")
            return t[i if len(t)>1 else 0].detach().cpu().float().numpy()
        results = []
        for i in range(len(photo)):
            shot, src = frame(photo, i), frame(source, i)
            if artwork is not None and artwork_mask is not None:
                mat = frame(artwork_mask, i)
                if mat.shape == src.shape[:2]:
                    src = np.dstack((src[..., :3], 1-np.clip(mat, 0, 1)))
                elif mat.any():
                    raise ValueError("Artwork mask size must match the artwork.")
            guard = frame(protect, i) if protect is not None else None
            if guard is not None and guard.shape != shot.shape[:2]:
                raise ValueError("Use a protection mask at the generated photo resolution.")
            if i == 0:
                pair = (preview(shot), preview(src), preview(guard) if guard is not None else None)
            results.append(render(shot, src, state, guard))
        token = secrets.token_urlsafe(24)
        with _lock:
            _cache[token] = pair
            while len(_cache)>6:
                _cache.popitem(last=False)
        outputs = tuple(torch.from_numpy(np.stack(items)) for items in zip(*results))
        return {"ui":{"mx_restore":[token], "mx_art":[artwork is not None]}, "result":outputs}
