"""Read the source file independently of the browser's reduced previews."""
from hashlib import file_digest
from pathlib import Path

import folder_paths
import numpy as np
import torch
from PIL import Image, ImageOps, ImageSequence

SUFFIXES = {".png", ".jpg", ".jpeg", ".webp"}
FORMATS = ("PNG", "JPEG", "WEBP")


def root():
    return Path(folder_paths.get_input_directory()).resolve()


def source(name):
    if not isinstance(name, str) or not name:
        raise ValueError("Select an image in Mintxmax Load Image.")
    base = root()
    relative = Path(name)
    if relative.is_absolute() or ".." in relative.parts or relative.suffix.lower() not in SUFFIXES:
        raise ValueError("Choose a PNG, JPEG or WebP in the input folder.")
    path = (base / relative).resolve(strict=True)
    if not path.is_relative_to(base) or not path.is_file() or path.suffix.lower() not in SUFFIXES:
        raise ValueError("Invalid input image.")
    return path


def png16(path, orientation):
    # Pillow reduces multichannel 16-bit PNGs to 8 bits. Use ComfyUI's PyAV.
    import av
    decoder = av.CodecContext.create("png", "r")
    frame = decoder.decode(av.Packet(path.read_bytes()))[0]
    pixels = frame.to_ndarray(format="rgba64le")
    if orientation in (2, 3, 4, 5, 6, 7, 8):
        if orientation >= 5:
            pixels = pixels.transpose(1, 0, 2)
        if orientation in (2, 3, 6, 7):
            pixels = pixels[:, ::-1]
        if orientation in (3, 4, 7, 8):
            pixels = pixels[::-1]
    return pixels.astype(np.float32) / 65535.0


def read_pixels(path):
    with Image.open(path, formats=FORMATS) as im:
        if im.format == "PNG":
            with path.open("rb") as f:
                header = f.read(25)
            if header[24] == 16:
                if getattr(im, "is_animated", False):
                    raise ValueError("Animated 16-bit PNG is unsupported. Use individual frames.")
                return png16(path, im.getexif().get(274, 1))[None]
        frames = []
        for frame in ImageSequence.Iterator(im):
            upright = ImageOps.exif_transpose(frame)
            frames.append(np.asarray(upright.convert("RGBA"), dtype=np.uint8))
        return np.stack(frames).astype(np.float32) / 255.0


class MintxmaxLoadImage:
    CATEGORY = "Mintxmax"
    FUNCTION = "load"
    RETURN_TYPES = ("IMAGE", "MASK")
    DESCRIPTION = "Browse the input folder or drop a PNG, JPEG or WebP. Transparent pixels become white in MASK."

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"image": ("MINTXMAX_FILE", {})}}

    @classmethod
    def VALIDATE_INPUTS(cls, image):
        try:
            source(image)
        except (ValueError, OSError, RuntimeError):
            return "Select an available PNG, JPEG or WebP from the input folder."
        return True

    @classmethod
    def IS_CHANGED(cls, image):
        with source(image).open("rb") as f:
            return file_digest(f, "sha256").hexdigest()

    def load(self, image):
        pixels = read_pixels(source(image))
        rgb = np.ascontiguousarray(pixels[..., :3])
        mask = np.ascontiguousarray(1.0 - pixels[..., 3])
        return torch.from_numpy(rgb), torch.from_numpy(mask)
