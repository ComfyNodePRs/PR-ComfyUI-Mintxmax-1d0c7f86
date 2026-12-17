# Mintxmax Performance Monitor

Add one monitor anywhere on the canvas. It needs no wires and never becomes a generation output. Start a run with the workflow open. The main panel shows elapsed execution time, active node, progress, GPU load, temperature, VRAM, system RAM, and previous and average successful run times. A dash means no reading is available.

## History

History opens the last 50 observed runs in this ComfyUI browser tab, newest first in the list and oldest first in the bar chart. Choose a run to see loader, text encoding, sampling and VAE decode times when present, plus individual node times and the longest observed node. Clear history removes the recorded runs for this tab.

All monitors in one tab share events, history and one hardware request loop. Refreshing the page clears history. Closed or disconnected tabs cannot record runs. The monitor observes runs reported to the browser client, including other workflows if you switch while it is mounted. Interrupted, incomplete and failed runs stay in history but are excluded from the average.

## Estimates

- Total time uses server start and finish timestamps, falling back to browser elapsed time. Queue waiting is excluded. Stage and node times use browser receipt of execution events. Network delay, lazy weight loading and asynchronous GPU work can shift attribution. The longest node is a clue for profiling.
- Progress weights non-cached planned nodes equally and uses reported step fractions. The estimate may vary with lazy branches, partial runs or subgraphs. Progress can remain indeterminate when queue data is unavailable. During sampling the rate and remaining time refer to that sampler. Otherwise the ETA extrapolates overall progress.
- Hardware is sampled roughly every two seconds. Peak VRAM is the largest device-wide reading observed during the run. Very brief peaks can be missed. RAM comes from psutil. NVIDIA temperature and utilisation use optional NVML bindings (install nvidia-ml-py in the ComfyUI environment) and require a GPU UUID from PyTorch. CUDA memory readings can still be available without it. Values may include other processes.
