"""Read-only performance data for an unconnected frontend monitor."""
import asyncio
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
    SEARCH_ALIASES = ["Run Timer", "GPU monitor", "performance history"]
    DESCRIPTION = "Independent run timer and resource monitor. Add to the canvas without connecting it."

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {}}

    def monitor(self):
        return ()


def _read_gpu():
    data = {}
    try:
        import torch
        if not torch.cuda.is_available():
            return data
        idx = torch.cuda.current_device()
        free, total = torch.cuda.mem_get_info(idx)
        data.update(used=(total-free)//1048576, total=total//1048576)
        uuid = getattr(torch.cuda.get_device_properties(idx), "uuid", None)
        if not uuid:
            return data
        import pynvml as nv
        nv.nvmlInit()
        try:
            # Physical indices can differ from the visible CUDA device order.
            uid = str(uuid)
            if not uid.startswith(("GPU-", "MIG-")):
                uid = "GPU-" + uid
            handle = nv.nvmlDeviceGetHandleByUUID(uid)
            try:
                data["gpu"] = int(nv.nvmlDeviceGetUtilizationRates(handle).gpu)
            except nv.NVMLError:
                pass
            data["temp"] = int(nv.nvmlDeviceGetTemperature(handle, nv.NVML_TEMPERATURE_GPU))
        finally:
            nv.nvmlShutdown()
    except Exception:
        # Monitoring is optional on CPU-only hosts and restricted GPU rentals.
        pass
    return data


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
