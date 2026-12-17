"""Run with the ComfyUI Python interpreter. Never install packages on node import."""
import argparse
import asyncio
import os
from pathlib import Path
import sys
import tempfile

import aiohttp

if __package__:
    from .model_safety import LIMIT, check_url, checkpoint, read_checkpoint, redirect, verified
else:
    from model_safety import LIMIT, check_url, checkpoint, read_checkpoint, redirect, verified

ROOT = Path(__file__).resolve().parents[2]
URL = "https://huggingface.co/kornia/xfeat/resolve/main/xfeat.safetensors"


async def fetch():
    url = URL
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=90),
                                     auto_decompress=False, headers={"Accept-Encoding":"identity"}) as session:
        for _ in range(6):
            async with session.get(check_url(url), allow_redirects=False) as response:
                if response.status in (301, 302, 303, 307, 308):
                    url = redirect(url, response.headers.get("Location"))
                    continue
                if response.status != 200:
                    raise RuntimeError("XFeat download failed.")
                data = bytearray()
                async for chunk in response.content.iter_chunked(65536):
                    if len(data) + len(chunk) > LIMIT:
                        raise ValueError("XFeat download too large.")
                    data.extend(chunk)
                return verified(bytes(data))
    raise ValueError("Too many redirects.")


def prepare(models, download):
    dest = checkpoint(models)
    if dest.exists() or not download:
        return read_checkpoint(models)
    data = asyncio.run(fetch())
    dest = checkpoint(models)
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        part = Path(tmp) / "model"
        part.write_bytes(data)
        os.link(part, dest)
    return data


def main():
    parser = argparse.ArgumentParser(description="Verify the optional XFeat model.")
    parser.add_argument("--download", action="store_true",
                        help="Download missing XFeat weights from Hugging Face.")
    args = parser.parse_args()
    sys.path.insert(0,str(ROOT))
    import torch
    import folder_paths
    if tuple(map(int,torch.__version__.split("+")[0].split(".")[:3])) < (2,5,1):
        raise RuntimeError("Use ComfyUI with PyTorch 2.5.1 or later.")
    try:
        import cv2
        from safetensors.torch import load
        from kornia.feature.xfeat import XFeat
    except ImportError as exc:
        raise RuntimeError("Install optional dependencies using the manual commands in AUTO_LABEL.md.") from exc
    if not hasattr(cv2, "USAC_MAGSAC"):
        raise RuntimeError("Use an OpenCV build with USAC_MAGSAC support. See AUTO_LABEL.md.")
    cv2.SIFT_create()
    data = prepare(folder_paths.models_dir, args.download)
    XFeat().net.load_state_dict(load(data))
    print("Mintxmax Auto Label Restore ready. Restart ComfyUI.")


if __name__=="__main__":
    main()
