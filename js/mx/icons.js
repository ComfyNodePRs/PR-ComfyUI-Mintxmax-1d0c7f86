// Original single-stroke glyphs on a 16 unit grid.
const layers="M1 5 8 1.5 15 5 8 8.5Z M1 8.3 8 11.8 15 8.3 M1 11.4 8 15 15 11.4";
const paths={
    MintxmaxPerformanceMonitor:"M2 12a7 7 0 1 1 12 0 M8 10 12 5 M4 13H12",
    MintxmaxAutoLabelRestore:"M2 6V2H6 M10 2H14V6 M14 10V14H10 M6 14H2V10 M5 8 7 10 11 6",
    MintxmaxProductIdentityRestore:"M2 3 13 1 15 13 3 15Z M5 6 11 5 M6 9 10 8 M6 12 9 11",
    Mintxmax:layers,
    MintxmaxLoadImage:"M2 2H14V14H2Z M2 11 6 7 10 11 12 9 14 11 M10 5h1",
    MintxmaxLoadImageMini:"M2 5V2H5 M11 2H14V5 M14 11V14H11 M5 14H2V11 M4 10 7 7 10 10 12 8",
    MintxmaxLoadDiffusionModel:"M8 1 14 4.5V11.5L8 15 2 11.5V4.5Z M2 4.5 8 8 14 4.5 M8 8V15",
    MintxmaxLoadTextEncoder:"M2 5V2H14V5 M8 2V14 M5 14H11",
    MintxmaxLoadVAE:"M1 3H5L11 13H15 M1 13H5L11 3H15 M13 1 15 3 13 5 M13 11 15 13 13 15",
    MintxmaxLoRAManager:"M1 4H4 M8 4H15 M4 2H8V6H4Z M1 12H9 M13 12H15 M9 10H13V14H9Z",
    MintxmaxAttentionOptimizer:"M1 8Q8 -2 15 8Q8 18 1 8Z M6 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0",
    MintxmaxSmartPrompt:"M2 14 3 10 12 1 15 4 6 13Z M10 3 13 6 M10 14H15",
    MintxmaxSeedController:"M2 2H14V14H2Z M5 5h.5 M8 8h.5 M11 11h.5",
    MintxmaxResolutionManager:"M1 3H15V13H1Z M4 10 8 6 M4 7V10H7 M10 6H12V8",
    MintxmaxQwenImageEncoder:"M6 2H2V14H6 M10 2H14V14H10 M5 8H11 M8 5 11 8 8 11",
    MintxmaxAdvancedSampler:"M1 8H4L6 2 9 14 12 8H15",
    MintxmaxImageViewer:"M7 2a5 5 0 1 0 .01 0 M11 11 15 15 M5 7H9 M7 5V9"
};
const cache=new Map();
export function glyph(id){
    const d=paths[id]||layers;
    if(!cache.has(d))cache.set(d,new Path2D(d));
    return cache.get(d);
}
