# Mintxmax Advanced Sampler

Connect the model, positive and negative conditioning, starting latent and seed. Send the LATENT output to VAE Decode. For visual history, wire the Seed Controller seed directly to this sampler. For seed variation, also connect the controller’s MODEL output.

The Qwen workflow starts with 25 steps, CFG 5, er_sde, beta and denoise 1.00. Keep denoise at 1.00 on an empty canvas. For an encoded source, lower denoise to preserve more of the starting image. Lock the external seed and change one setting at a time when comparing results.

Sampling uses the installed ComfyUI KSampler, including its preview callbacks, masks, batch indices and algorithm lists. New nodes default to the first available choice if er_sde or beta is missing. For an imported workflow with an unavailable selection, explicitly choose a supported alternative before running.
