# Mintxmax Performance Monitor

Add one monitor anywhere on the canvas. It needs no wires and never becomes a generation output. Start a run with the workflow open. The main panel shows elapsed execution time, active node, progress, GPU load, temperature, VRAM, system RAM, previous and average successful run times, and estimated compute cost. A dash means no reading is available.

## History

History opens the last 50 observed runs in this ComfyUI browser tab, newest first in the list and oldest first in the bar chart. Choose a run to see loader, text encoding, sampling and VAE decode times when present, plus individual node times and the longest observed node. Export JSON downloads a local benchmark report with timings, node types, rates and estimated costs. It excludes prompts, image content and filenames.

All monitors in one tab share events, history, session time and one hardware request loop. Refreshing the page clears history. Closed or disconnected tabs cannot record runs. The monitor observes runs reported to the browser client, including other workflows if you switch while it is mounted. Interrupted, incomplete and failed runs stay in history but are excluded from the average.

## Estimates

- Total time uses server start and finish timestamps, falling back to browser elapsed time. Queue waiting is excluded. Stage and node times use browser receipt of execution events. Network delay, lazy weight loading and asynchronous GPU work can shift attribution. The longest node is a clue for profiling.
- Progress weights non-cached planned nodes equally and uses reported step fractions. The estimate may vary with lazy branches, partial runs or subgraphs. Progress can remain indeterminate when queue data is unavailable. During sampling the rate and remaining time refer to that sampler. Otherwise the ETA extrapolates overall progress.
- Hardware is sampled roughly every two seconds. Peak VRAM is the largest device-wide reading observed during the run. Very brief peaks can be missed. RAM comes from psutil. NVIDIA temperature and utilisation need nvidia-smi. CUDA memory readings can still be available without it. Values may include other processes.
- In History, enter your current hourly USD rate. The default 0.314 is an example. A zero budget disables warnings. The rate and budget are workflow properties. Estimates always use the current rate, including for older results. Run cost is elapsed seconds times hourly rate divided by 3600. Cost per image uses the largest observed uncached image output batch to avoid counting duplicate viewers. Separate output branches may be undercounted.
- Session cost includes idle time since first opening a monitor in this tab or resetting the session. Reset session clears the shared history. The clock does not know when the actual rental began. Storage, network costs, provider fees and changing prices are excluded. Budget warnings do not stop a rental or a workflow.
