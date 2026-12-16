"""Qwen Image 2.1 reference routing. ComfyUI owns vision, VAE and latent sizing."""
import json
import re

import numpy as np
import torch


def _read(settings):
    data = json.loads(settings) if isinstance(settings, str) else settings
    count = int(data.get("count", 4))
    size = int(data.get("resolution", 1024))
    if not 1 <= count <= 16 or not 0 <= size <= 4096 or size % 32:
        raise ValueError("Choose 1–16 slots and a resolution from 0 to 4096 in steps of 32.")
    rows = data.get("refs", [])
    refs = {}
    for slot in range(1, count + 1):
        row = rows[slot - 1] if slot <= len(rows) else {}
        weight = int(row.get("weight", 100)) if data.get("mix") else 100
        region = row.get("region", "Full") if data.get("mix") else "Full"
        if not 0 <= weight <= 100:
            raise ValueError("Influence must be between 0 and 100.")
        if row.get("enabled", True) and weight:
            refs[slot] = (row, weight, region)
    return data, size, refs


def _groups(refs):
    # Layer each strength interval over the regions it covers. The resulting
    # masks sum to one everywhere, including the text-only remainder.
    if all(w == 100 and r == "Full" for _, w, r in refs.values()):
        return {tuple(refs): None}
    y, x = np.indices((128, 128))
    areas = {"Full": True, "Left": x < 64, "Right": x >= 64,
             "Top": y < 64, "Bottom": y >= 64,
             "Centre": (x >= 32) & (x < 96) & (y >= 32) & (y < 96)}
    groups = {}
    previous = 0
    for level in sorted({100} | {w for _, w, _ in refs.values()}):
        codes = np.zeros(x.shape, dtype=np.int32)
        for slot, (_, weight, region) in refs.items():
            if region not in areas:
                raise ValueError(f"Unknown reference region {region}")
            if weight >= level:
                codes |= np.asarray(areas[region], dtype=np.int32) << (slot - 1)
        for code in np.unique(codes):
            key = tuple(i for i in refs if int(code) & (1 << (i - 1)))
            if key not in groups:
                if len(groups) >= 8:
                    raise ValueError("More than 8 conditioning groups. Use fewer regions or matching strengths.")
                groups[key] = np.zeros((1, 128, 128), dtype=np.float32)
            groups[key][0] += (codes == code) * ((level - previous) / 100)
        previous = level
    return groups


def _text(text, refs, slots, guide=False):
    tags = {slot: f"<image{i}>" for i, slot in enumerate(slots, 1)}
    active = list(refs)

    def replace(match):
        fixed, index = match.groups()
        if fixed:
            return tags.get(int(fixed), "")
        i = int(index) - 1
        return tags.get(active[i], "") if 0 <= i < len(active) else ""

    def resolve(value):
        return re.sub(r"(?<!\w)@(1[0-6]|[1-9])\b|<image(1[0-6]|[1-9])>", replace, value)

    lines = []
    if guide:
        for slot in slots:
            row = refs[slot][0]
            role = row.get("role", "General")
            instruction = resolve(row.get("note", "").strip())
            if role == "Identity":
                role = "Preserve the subject's identity, facial features and proportions"
            if role != "General" or instruction:
                lines.append(f"{tags[slot]}: " + " — ".join(
                    part for part in (role if role != "General" else "", instruction) if part))
    return "\n".join([resolve(text), *lines])


class MintxmaxQwenImageEncoder:
    CATEGORY = "Mintxmax"
    FUNCTION = "encode"
    RETURN_TYPES = ("CONDITIONING", "CONDITIONING", "LATENT")
    RETURN_NAMES = ("positive", "negative", "latent")

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"clip": ("CLIP",), "settings": ("MINTXMAX_QWEN", {})},
                "optional": {"vae": ("VAE",), "prompt": ("STRING", {"forceInput": True}),
                             "negative_prompt": ("STRING", {"forceInput": True}),
                             **{f"image_{i}": ("IMAGE", {"lazy": True}) for i in range(1, 17)}}}

    def check_lazy_status(self, clip, settings, **inputs):
        refs = _read(settings)[2]
        return [f"image_{i}" for i in refs if inputs.get(f"image_{i}", False) is None]

    def encode(self, clip, settings, vae=None, prompt=None, negative_prompt=None, **inputs):
        try:
            from comfy_extras.nodes_qwen import TextEncodeQwenImage21
        except ImportError as exc:
            raise RuntimeError("This node needs ComfyUI with TextEncodeQwenImage21 support.") from exc
        data, size, refs = _read(settings)
        refs = {i: row for i, row in refs.items() if inputs.get(f"image_{i}") is not None}
        pos = data.get("positive", "") if prompt is None else prompt
        neg = data.get("negative", "") if negative_prompt is None else negative_prompt
        outputs = ([], [])
        latent = None
        first = next(iter(refs), None)
        for slots, mask in _groups(refs).items():
            result = TextEncodeQwenImage21.execute(
                clip=clip, vae=vae, resolution=size,
                prompt=_text(pos, refs, slots, data.get("guide")) if data.get("posOn", True) else "",
                negative_prompt=_text(neg, refs, slots) if data.get("negOn", True) else "",
                images={f"image_{j}": inputs[f"image_{i}"] for j, i in enumerate(slots, 1)}
            ).result
            if mask is None:
                return result
            if latent is None and first in slots:
                latent = result[2]
            tensor = torch.from_numpy(mask)
            for target, branch in zip(outputs, result[:2]):
                target.extend([[value, {**meta, "mask": tensor, "mask_strength": 1.0,
                                       "set_area_to_bounds": False}] for value, meta in branch])
        return (*outputs, latent)
