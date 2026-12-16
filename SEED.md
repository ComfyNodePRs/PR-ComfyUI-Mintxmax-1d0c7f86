# Mintxmax Seed Controller

Connect seed to the sampler's seed input. Settings are compact by default. The accompanying Qwen Image 2.1 workflow starts at 8718499852 in Random mode with 16 random digits. The first full queue submission rolls a new seed. Lock before queuing to run the displayed value.

## Controls

- Random uses browser cryptographic randomness. Settings lets you choose 1–19 digits. The digit setting applies to newly generated numbers only.
- Fixed retains the typed number. New generates a random value and switches to Fixed so that the next run uses that exact number.
- Increment and Decrement step by one before each normal queue submission. They wrap at the endpoints of 0–18446744073709551615. Seeds are stored as decimal strings to avoid JavaScript rounding.
- Lock freezes the current settings without changing the selected mode. Unlock resumes that mode. Copy copies the decimal seed.
- Previous restores the last different completed seed and its variation settings, and locks it. Click Restore on an individual history card to restore a specific run even when seeds repeat.

The ComfyUI frontend resolves settings before queueing. Saving a workflow does not roll. Failed or cancelled submissions may advance the field. Partial runs and directly submitted API prompts reuse the supplied value. For API jobs send settings as a decimal string or a JSON string with seed, secondary and strength. Use strings for both seeds.

## Thumbnail history

After a successful run, the open controller reads the completed ComfyUI job, checks the controller identity and follows the sampler's seed connection to a standard VAE Decode and Save Image or Preview Image output. It prefers the first saved image, using the first frame of a batch. It does not use live previews. Unrecognised image paths, inaccessible files or disabled thumbnail storage yield a numerical record when the job and seed are available. The supplied graph uses sampler 11, decoder 12 and Save Image 40.

History keeps up to 36 entries per controller in this browser on this site. It requires the workflow to be open and the success event and job history to be available. Thumbnail snapshots are small JPEGs in browser storage. A browser storage quota can limit persistence. Turn off Save thumbnails in History for future runs. Clear history removes local records without deleting output files. Images and history are not embedded in workflow JSON.

Select 2–9 thumbnails and choose Compare. The grid reuses existing results without queuing work. Keep the prompt, model, sampler, reference images and other settings unchanged for a controlled comparison. Restoring a card restores seed and variation values only.

## Experimental noise variation

Route your model through this node to the same KSampler that receives its seed. The accompanying workflow already connects both. If only the integer output is connected, leave variation at zero.

A zero strength or equal seeds leaves the model untouched. Positive strengths attach a sampler wrapper to a clone. It blends the primary noise and independently generated secondary noise using cosine and sine weights, preserving expected variance for independent standard Gaussian noise. At 100% only the secondary initial noise is used. The original seed still governs the sampler's other stochastic operations, so the result can differ from a normal run using the secondary seed. The secondary uses a separate CPU generator and ordinary sequential batch order. Custom batch indices, nested latents and third-party sampling implementations are not targeted. Zero noise remains zero. Additional tensors increase memory use.

Validated against the ComfyUI 0.46.0 wrapper interface and frontend 1.59.6 queue hooks with simulated UI, jobs and numerical tensors. Live GPU sampling and browser rendering remain unverified.

Reference: ComfyUI-Pixaroma seed conventions (MIT, see NOTICE.txt). Mintxmax uses a separate widget, native queue lifecycle and local history format.
