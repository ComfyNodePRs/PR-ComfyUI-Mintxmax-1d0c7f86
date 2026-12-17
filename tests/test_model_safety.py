"""Run with python -m unittest discover -s tests from the pack root."""
import asyncio
import hashlib
import importlib
from pathlib import Path
import sys
import tempfile
from types import ModuleType, SimpleNamespace as NS
import unittest
from unittest.mock import AsyncMock, Mock, patch

from aiohttp import web

pack = ModuleType("mx_test")
pack.__path__ = [str(Path(__file__).resolve().parents[1])]
routes = web.RouteTableDef()
folders = Mock()
with patch.dict(sys.modules, {
    "mx_test": pack, "folder_paths": folders,
    "server": NS(PromptServer=NS(instance=NS(routes=routes))),
    "mx_test.model_browser": NS(routes=routes, sidecar=lambda _: None),
    "mx_test.model_info": NS(read_header=Mock()),
}):
    hf, safety, installer, lora, monitor = [
        importlib.import_module("mx_test." + name) for name in
        ("hf_download", "model_safety", "install_auto", "lora_library", "performance_monitor")
    ]


class Safety(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        folders.models_dir = self.root
        self.url = "https://huggingface.co/org/project/blob/main/x.safetensors"

    def test_urls(self):
        self.assertEqual(hf.parse_url(self.url)[0], self.url.replace("/blob/", "/resolve/"))
        for bad in ("../x", "%2e%2e/x", "aux", "x%5cy", "x%00"):
            with self.assertRaises(ValueError):
                hf.parse_url(self.url.replace("x.safetensors", bad + ".safetensors"))

    def test_redirects(self):
        self.assertEqual(safety.redirect(self.url, "/file"), "https://huggingface.co/file")
        safety.check_url("https://cas-bridge.xethub.hf.co/file?signature=a")
        for bad in ("//other.example", "http://huggingface.co", "https://x.hf.co",
                    "https://user@huggingface.co", "https://huggingface.co:123", None):
            with self.assertRaises(ValueError):
                safety.redirect(self.url, bad)

    def test_symlinks(self):
        for group in ("mintxmax", "diffusion_models"):
            (self.root/group).symlink_to(self.root.parent, target_is_directory=True)
            with self.assertRaises(ValueError):
                safety.destination(self.root, group, "x.safetensors")

    def test_offline_and_no_replace(self):
        with patch.object(installer, "fetch", new_callable=AsyncMock) as fetch:
            with self.assertRaises(ValueError):
                installer.prepare(self.root, False)
            dest = safety.checkpoint(self.root)
            dest.parent.mkdir()
            dest.write_bytes(b"invalid")
            with self.assertRaises(ValueError):
                installer.prepare(self.root, True)
            fetch.assert_not_called()
            self.assertEqual(dest.read_bytes(), b"invalid")

    def test_install(self):
        data = b"test"
        with patch.object(safety, "SHA256", hashlib.sha256(data).hexdigest()), \
                patch.object(installer, "fetch", return_value=data) as fetch:
            self.assertEqual(installer.prepare(self.root, True), data)
            self.assertEqual(installer.prepare(self.root, False), data)
            fetch.assert_awaited_once()

    def test_lora(self):
        folder = self.root / "loras"
        folder.mkdir()
        path = folder / "a.safetensors"
        path.touch()
        folders.get_folder_paths.return_value = [str(folder)]
        folders.get_full_path_or_raise.return_value = str(path)
        self.assertEqual(lora.resolve(path.name, {path.name}), path)
        path.unlink()
        outside = self.root / "outside"
        outside.touch()
        path.symlink_to(outside)
        with self.assertRaises(ValueError):
            lora.resolve(path.name, {path.name})

    def test_consent(self):
        with self.assertRaises(web.HTTPForbidden):
            asyncio.run(lora.lookup(NS(headers={})))
        with patch.object(hf, "KEY", self.root / "missing"):
            with self.assertRaises(web.HTTPForbidden):
                hf.authorize(NS(headers={}))

    def test_gpu(self):
        cuda, nv = Mock(), Mock()
        cuda.mem_get_info.return_value = (2**20, 3*2**20)
        cuda.get_device_properties.return_value = NS(uuid="abc")
        nv.nvmlDeviceGetUtilizationRates.return_value = NS(gpu=80)
        nv.nvmlDeviceGetTemperature.return_value = 55
        with patch.dict(sys.modules, {"torch": NS(cuda=cuda), "pynvml": nv}):
            self.assertEqual(monitor._read_gpu(), dict(used=2,total=3,gpu=80,temp=55))
            nv.nvmlDeviceGetHandleByUUID.assert_called_once_with("GPU-abc")
            nv.nvmlShutdown.assert_called_once()
            sys.modules["pynvml"] = None
            self.assertEqual(monitor._read_gpu(), dict(used=2,total=3))
            cuda.is_available.return_value = False
            self.assertEqual(monitor._read_gpu(), {})

    def test_download_redirect_rejected_before_second_request(self):
        response = NS(status=302, headers={"Location": "https://other.example/file"})
        with patch.object(hf.aiohttp, "ClientSession") as factory:
            session = factory.return_value.__aenter__.return_value
            session.get = Mock(return_value=AsyncMock())
            session.get.return_value.__aenter__.return_value = response
            with self.assertRaises(ValueError):
                asyncio.run(installer.fetch())
            session.get.assert_called_once_with(installer.URL, allow_redirects=False)
            session.get.reset_mock()
            asyncio.run(hf.transfer(self.url, self.root / "x.safetensors"))
            self.assertEqual(hf.status["state"], "failed")
            self.assertEqual(session.get.call_count, 1)
            self.assertFalse((self.root / "x.safetensors").exists())

    def test_civitai_only_sends_hash(self):
        path = self.root / "private.safetensors"
        path.write_bytes(b"local")
        async def chunks(size):
            yield b'{"trainedWords":["test"]}'
        response = NS(status=200, content_type="application/json", content=NS(iter_chunked=chunks))
        with patch.object(lora, "resolve", return_value=path), patch.object(lora.aiohttp, "ClientSession") as factory:
            session = factory.return_value.__aenter__.return_value
            session.get = Mock(return_value=AsyncMock())
            session.get.return_value.__aenter__.return_value = response
            result = asyncio.run(lora.lookup(NS(headers={"X-Mintxmax-Lookup":"confirm"}, query={"name":path.name})))
            self.assertIn("test", result.text)
            session.get.assert_called_once_with("https://civitai.com/api/v1/model-versions/by-hash/" +
                                                hashlib.sha256(b"local").hexdigest(), allow_redirects=False)
