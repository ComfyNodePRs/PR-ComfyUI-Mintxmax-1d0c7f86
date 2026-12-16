# Mintxmax Load Diffusion Model

Install the Mintxmax directory under ComfyUI/custom_nodes, restart ComfyUI, then hard refresh the page. Leave only one active copy of the pack. No separate pip install is needed on a standard ComfyUI 0.46.0 installation.

## Using the browser

- Double-click the canvas and search for Mintxmax Load Diffusion Model. Connect MODEL to the same input that received the original Load Diffusion Model output. Existing workflow JSON is left unchanged.
- New nodes prefer qwen_image_2.1_int8_convrot.safetensors in the root of the diffusion model library when present. Otherwise select a model. Saved selections take priority. Keep weight_dtype on default for prequantised files unless the author specifies otherwise.
- Put a cover beside a model. For cat.safetensors, use cat.preview.png, cat.png or cat.safetensors.png. Lowercase .webp, .jpg and .jpeg work too. Initials appear without a cover. Refresh after adding files.
- Favourites stay in local browser storage for the current site. Recent lists the last 12 successful loads by this node on this server, shared across its users, until restart. Cache hits do not trigger a new load. Click Recent to refresh.
- The selected filename, filter and tab travel with the workflow. Models and covers must exist on the destination server.
- File size is disk usage in binary units, not VRAM. Precision describes the dominant tensor type by bytes. Mixed and custom quantisation formats may differ from the computation type. Architecture detection uses tensor signatures, metadata or a filename estimate. No weights are loaded to make the preview.
- VAE and encoder suggestions are filename-based hints for selected families. They do not change nodes, validate wiring or guarantee compatibility. Check the model card, particularly for specialised loaders or transformers split into shards.

## Optional public Hugging Face downloads

Only enable on a trusted, access-controlled server. In a JupyterLab terminal as the same OS user as ComfyUI, run the following once. The key stays in that user's home directory. Keep it private.

    (umask 077; python3 -c 'import pathlib,secrets; p=pathlib.Path.home()/".mintxmax-download-key"; p.open("x").write(secrets.token_hex(32))')
    cat ~/.mintxmax-download-key

Paste the printed key into the node's local key field. This is not a Hugging Face access token. Never paste an HF token. The field is not serialized in workflows. Paste a public Hugging Face file link using /resolve/main/ or /blob/main/ and press Download. Only trusted standalone diffusion .safetensors files should be used. Verify the publisher, license and checksum separately. Model downloads consume Vast.ai storage and network resources.

One server-wide job at a time. Status and Cancel act on that job. Maximum 100 GiB per file with 2 GiB free space reserved at start. No private or gated repos, auth tokens, automatic retries, resume, custom output paths or overwrites. Data is staged in a temporary file, structurally checked and then linked into models/diffusion_models. This requires hard-link support. A valid file structure does not verify the model identity. Refresh and select the downloaded file manually. To disable new downloads, rename the key file.

## Validation scope

Checked with Python 3.12.16 and simulated ComfyUI services, synthetic headers, mocked frontend controls and offline download responses. Verified the 0.46.0 native UNETLoader option mapping with the heavy model loading call stubbed. No full ComfyUI, GPU, real model, live Hugging Face transfer or visual browser test was performed.
