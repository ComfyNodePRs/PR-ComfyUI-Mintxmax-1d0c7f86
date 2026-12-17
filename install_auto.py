"""Run with the ComfyUI Python interpreter. Never install packages on node import."""
import hashlib
import os
from pathlib import Path
import sys
import tempfile
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
URL = "https://huggingface.co/kornia/xfeat/resolve/main/xfeat.safetensors"
SHA256 = "d094564230ecab7d3984c0fae055dce9e80050c0fd2fdcf96b165576af5e8571"


def download(dest):
    if dest.exists() and hashlib.sha256(dest.read_bytes()).hexdigest() == SHA256:
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        part = Path(tmp)/"model"
        with urllib.request.urlopen(URL, timeout=90) as response:
            data = response.read(8*1024*1024)
        if hashlib.sha256(data).hexdigest() != SHA256:
            raise RuntimeError("XFeat checksum failed. No model installed.")
        part.write_bytes(data)
        os.replace(part,dest)


def main():
    sys.path.insert(0,str(ROOT))
    import torch
    import folder_paths
    if tuple(map(int,torch.__version__.split("+")[0].split(".")[:3])) < (2,5,1):
        raise RuntimeError("Use ComfyUI with PyTorch 2.5.1 or later.")
    try:
        import cv2
        from safetensors.torch import load_file
        from kornia.feature.xfeat import XFeat
    except ImportError as exc:
        raise RuntimeError("Install optional dependencies using the manual commands in AUTO_LABEL.md.") from exc
    if not hasattr(cv2, "USAC_MAGSAC"):
        raise RuntimeError("Use an OpenCV build with USAC_MAGSAC support. See AUTO_LABEL.md.")
    cv2.SIFT_create()
    dest = Path(folder_paths.models_dir)/"mintxmax"/"xfeat.safetensors"
    download(dest)
    XFeat().net.load_state_dict(load_file(str(dest), device="cpu"))
    print("Mintxmax Auto Label Restore ready. Restart ComfyUI.")


if __name__=="__main__":
    main()
