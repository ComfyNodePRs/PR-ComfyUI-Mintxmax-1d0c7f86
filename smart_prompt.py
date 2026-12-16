"""Prompt composition and optional local token counts for the Mintxmax editor."""
import asyncio
from functools import lru_cache
from pathlib import Path
from threading import Lock

from aiohttp import web
from server import PromptServer

_lock = Lock()
_slots = asyncio.Semaphore(2)
_PROFILES = ("qwen", "clip")


@lru_cache(maxsize=2)
def _tokenizer(profile):
    from comfy import sd1_clip
    from transformers import CLIPTokenizer, Qwen2Tokenizer

    root = Path(sd1_clip.__file__).resolve().parent
    if profile == "qwen":
        cls, directory = Qwen2Tokenizer, root / "text_encoders" / "qwen25_tokenizer"
    elif profile == "clip":
        cls, directory = CLIPTokenizer, root / "sd1_tokenizer"
    else:
        raise ValueError("Unsupported tokenizer")
    if not directory.is_dir():
        raise FileNotFoundError("Tokenizer assets unavailable")
    return cls.from_pretrained(str(directory), local_files_only=True)


def _count(profile, text):
    if not text:
        return 0
    with _lock:
        return len(_tokenizer(profile).encode(text, add_special_tokens=False, truncation=False))


@PromptServer.instance.routes.post("/mintxmax/prompt/tokens")
async def tokens(request):
    if request.content_length and request.content_length > 524288:
        raise web.HTTPRequestEntityTooLarge(max_size=524288, actual_size=request.content_length)
    try:
        data = await request.json()
    except (TypeError, ValueError, RecursionError):
        raise web.HTTPBadRequest(text="Invalid request")
    if not isinstance(data, dict) or data.get("profile") not in _PROFILES:
        raise web.HTTPBadRequest(text="Unsupported tokenizer")
    text = data.get("text")
    if not isinstance(text, str) or len(text) > 65536:
        raise web.HTTPBadRequest(text="Live counts support up to 65536 characters")
    try:
        async with _slots:
            count = await asyncio.to_thread(_count, data["profile"], text)
    except (ImportError, AttributeError, OSError, TypeError, ValueError, RuntimeError):
        raise web.HTTPServiceUnavailable(text="Local tokenizer unavailable")
    return web.json_response({"tokens": count}, headers={"Cache-Control": "no-store"})


def _combine(first, second):
    if not second or not second.strip():
        return first
    if not first.strip():
        return second
    return first.rstrip() + ", " + second.lstrip()


class MintxmaxSmartPrompt:
    CATEGORY = "Mintxmax"
    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("text",)
    FUNCTION = "compose"
    SEARCH_ALIASES = ["Smart Prompt", "Prompt editor", "Mintxmax prompt"]
    DESCRIPTION = ("Write a prompt, optionally append text_in and add LoRA triggers. "
                   "Live counts cover typed text only. Choose before or after for trigger insertion.")

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "text": ("MINTXMAX_PROMPT", {}),
                "trigger_mode": (["off", "before", "after"], {"default": "off"}),
            },
            "optional": {
                "text_in": ("STRING", {"forceInput": True}),
                "triggers": ("STRING", {"forceInput": True}),
            },
        }

    def compose(self, text, trigger_mode="off", text_in=None, triggers=None):
        result = _combine(text, text_in)
        if trigger_mode == "before" and triggers and triggers.strip():
            result = _combine(triggers, result)
        elif trigger_mode == "after":
            result = _combine(result, triggers)
        return (result,)
