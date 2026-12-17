"""Shared checks for the optional installer and ComfyUI nodes."""
import hashlib
from pathlib import Path
from urllib.parse import urlsplit, urljoin

SHA256 = "d094564230ecab7d3984c0fae055dce9e80050c0fd2fdcf96b165576af5e8571"
LIMIT = 8 * 1024**2
HOSTS = frozenset({
    "huggingface.co", "cdn-lfs.huggingface.co", "cdn-lfs.hf.co",
    "cdn-lfs-us-1.hf.co", "cdn-lfs-eu-1.hf.co", "cas-bridge.xethub.hf.co",
})


def check_url(url):
    if not url or "\\" in url or any(ord(c) <= 32 or ord(c) == 127 for c in url):
        raise ValueError("Invalid download URL.")
    parts = urlsplit(url)
    if parts.scheme != "https" or parts.netloc not in HOSTS or parts.fragment:
        raise ValueError("Unsupported download host.")
    return url


def redirect(url, location):
    if not location or location.strip() != location or any(c in location for c in "\r\n\t"):
        raise ValueError("Invalid download redirect.")
    return check_url(urljoin(url, location))


def destination(models, group, name):
    root = Path(models).resolve()
    folder = root / group
    target = folder / name
    if (folder.parent != root or folder.is_symlink() or folder.resolve() != folder
            or target.parent != folder or target.is_symlink() or target.resolve() != target):
        raise ValueError("Use a regular model directory and file inside ComfyUI models.")
    return target


def checkpoint(models):
    return destination(models, "mintxmax", "xfeat.safetensors")


def verified(data):
    if len(data) > LIMIT or hashlib.sha256(data).hexdigest() != SHA256:
        raise ValueError("XFeat checksum failed. Check the model before reinstalling.")
    return data


def read_checkpoint(models):
    path = checkpoint(models)
    if not path.is_file():
        raise ValueError("Missing XFeat. Run install_auto.py --download and restart.")
    with path.open("rb") as f:
        return verified(f.read(LIMIT + 1))
