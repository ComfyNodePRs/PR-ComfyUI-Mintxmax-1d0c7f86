"""Mintxmax master registry. Keep workflow identifiers stable across releases."""
from .text_echo import Mintxmax
from .load_image import MintxmaxLoadImage
from .load_image_mini import MintxmaxLoadImageMini
from .diffusion import MintxmaxLoadDiffusionModel
from .text_encoder import MintxmaxLoadTextEncoder
from .vae import MintxmaxLoadVAE
from .lora_manager import MintxmaxLoRAManager
from .attention_optimizer import MintxmaxAttentionOptimizer
from .smart_prompt import MintxmaxSmartPrompt
from .seed_controller import MintxmaxSeedController
from .resolution_manager import MintxmaxResolutionManager
from .qwen_image_encoder import MintxmaxQwenImageEncoder
from .advanced_sampler import MintxmaxAdvancedSampler
from .image_viewer import MintxmaxImageViewer
from .product_restore import MintxmaxProductIdentityRestore
from .auto_label import MintxmaxAutoLabelRestore
from .performance_monitor import MintxmaxPerformanceMonitor

# Register the pack's HTTP endpoints once, on package import.
from . import browser, model_browser, hf_download, lora_library

WEB_DIRECTORY = "./js"

# Workflow ID, implementation, menu title. Add new modules above and one row here.
_NODES = (
    ("Mintxmax", Mintxmax, "Mintxmax Text Echo"),
    ("MintxmaxLoadImage", MintxmaxLoadImage, "Mintxmax Load Image"),
    ("MintxmaxLoadImageMini", MintxmaxLoadImageMini, "Mintxmax Load Image mini"),
    ("MintxmaxLoadDiffusionModel", MintxmaxLoadDiffusionModel, "Mintxmax Load Diffusion Model"),
    ("MintxmaxLoadTextEncoder", MintxmaxLoadTextEncoder, "Mintxmax Load Text Encoder"),
    ("MintxmaxLoadVAE", MintxmaxLoadVAE, "Mintxmax Load VAE"),
    ("MintxmaxLoRAManager", MintxmaxLoRAManager, "Mintxmax LoRA Manager"),
    ("MintxmaxAttentionOptimizer", MintxmaxAttentionOptimizer, "Mintxmax Attention Optimizer"),
    ("MintxmaxSmartPrompt", MintxmaxSmartPrompt, "Mintxmax Smart Prompt"),
    ("MintxmaxSeedController", MintxmaxSeedController, "Mintxmax Seed Controller"),
    ("MintxmaxResolutionManager", MintxmaxResolutionManager, "Mintxmax Resolution Manager"),
    ("MintxmaxQwenImageEncoder", MintxmaxQwenImageEncoder, "Mintxmax Qwen Image Encoder"),
    ("MintxmaxAdvancedSampler", MintxmaxAdvancedSampler, "Mintxmax Advanced Sampler"),
    ("MintxmaxImageViewer", MintxmaxImageViewer, "Mintxmax Image Viewer"),
    ("MintxmaxProductIdentityRestore", MintxmaxProductIdentityRestore, "Mintxmax Product Identity Restore"),
    ("MintxmaxAutoLabelRestore", MintxmaxAutoLabelRestore, "Mintxmax Auto Label Restore"),
    ("MintxmaxPerformanceMonitor", MintxmaxPerformanceMonitor, "Mintxmax Performance Monitor"),
)

NODE_CLASS_MAPPINGS = {key: cls for key, cls, _ in _NODES}
NODE_DISPLAY_NAME_MAPPINGS = {key: label for key, _, label in _NODES}
if len(_NODES) != len(NODE_CLASS_MAPPINGS):
    raise RuntimeError("Duplicate Mintxmax node identifier")
