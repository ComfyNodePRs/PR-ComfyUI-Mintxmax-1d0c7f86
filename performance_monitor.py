"""Read-only performance data for an unconnected frontend monitor."""
import asyncio
import os
import shutil
import subprocess
import time

from aiohttp import web
from server import PromptServer

_routes = PromptServer.instance.routes
_lock = asyncio.Lock()
_sample = None
_last = float("-inf")


class MintxmaxPerformanceMonitor:
    CATEGORY = "Mintxmax"
    FUNCTION = "monitor"
    RETURN_TYPES = ()
    SEARCH_ALIASES = ["Run Timer", "GPU monitor", "benchmark", "rental cost"]
    DESCRIPTION = "Independent run timer and resource monitor. Add to the canvas without connecting it."

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {}}

    def monitor(self):
        return ()


def _number(s):
    try:
        return int(s)
    except (TypeError, ValueError):
        return None


def _read_gpu():
    # Respect CUDA visibility. Prefer UUID over physical indices on rented GPUs.
    uuid = None
    memory = {}
    try:
        import torch
        if torch.cuda.is_available():
            idx = torch.cuda.current_device()
            props = torch.cuda.get_device_properties(idx)
            uuid = getattr(props, "uuid", None)
            free, total = torch.cuda.mem_get_info(idx)
            memory = dict(used=(total-free)//1048576, total=total//1048576)
        else:
            return {}
    except Exception:
        idx = 0
    tool = shutil.which("nvidia-smi")
    if not tool:
        return memory
    command = [tool, "--query-gpu=uuid,index,utilization.gpu,memory.used,memory.total,temperature.gpu",
               "--format=csv,noheader,nounits"]
    try:
        rows = subprocess.run(command, capture_output=True, text=True, timeout=1.5, check=True).stdout
    except (OSError, subprocess.SubprocessError):
        return memory
    visible = os.environ.get("CUDA_VISIBLE_DEVICES", "").split(",")
    device = visible[idx].strip() if idx < len(visible) else ""
    valid = [[part.strip() for part in line.split(",")] for line in rows.splitlines() if line.count(",")==5]
    for uid, index, gpu, used, total, temp in valid:
        if uuid:
            match = uid.removeprefix("GPU-").lower() == str(uuid).removeprefix("GPU-").lower()
        else:
            match = len(valid)==1 or (uid.startswith(device) if device.startswith("GPU-")
                                      else index==(device or str(idx)))
        if match:
            return dict(gpu=_number(gpu), temp=_number(temp),
                        used=_number(used) if _number(used) is not None else memory.get("used"),
                        total=_number(total) or memory.get("total"))
    return memory


def _sample_system():
    data = _read_gpu()
    try:
        import psutil
        ram = psutil.virtual_memory()
        data.update(ram=(ram.total-ram.available)//1048576, ramTotal=ram.total//1048576)
    except (ImportError, OSError, AttributeError):
        pass
    return data


@_routes.get("/mintxmax/performance")
async def performance(request):
    global _sample, _last
    async with _lock:
        if _sample is None or time.monotonic()-_last >= .9:
            _sample = await asyncio.to_thread(_sample_system)
            _last = time.monotonic()
        return web.json_response(_sample, headers={"Cache-Control":"no-store"})


def _plan(prompt, outputs):
    # Traverse just the requested output paths. Never return inputs or prompt text.
    todo = list(outputs)
    seen = {}
    while todo:
        key = str(todo.pop())
        if key in seen or key not in prompt:
            continue
        item = prompt[key]
        seen[key] = item.get("class_type", "Node")
        for v in item.get("inputs", {}).values():
            if isinstance(v, list) and len(v)==2 and isinstance(v[0], str) and isinstance(v[1], int):
                todo.append(v[0])
    return seen


@_routes.get("/mintxmax/performance/plan")
async def plan(request):
    key = request.query.get("id")
    result = {}
    queue = getattr(PromptServer.instance, "prompt_queue", None)
    read = getattr(queue, "get_current_queue_volatile", None)
    if key and read:
        running, _ = read()
        for job in running:
            if len(job)>=5 and str(job[1])==key:
                result = _plan(job[2], job[4])
                break
    return web.json_response(result, headers={"Cache-Control":"no-store"})
