// Only installed on Mintxmax shadow roots. No document-wide styles.
export const palette=Object.freeze({
    blue:"#0022CC",deep:"#080F40",gold:"#FEBB62",canvas:"#121212",surface:"#1E1E1E",
    header:"#242424",line:"#363636",edge:"#737373",white:"#FFFFFF",label:"#D9D9D9",
    muted:"#9A9A9A",focus:"#8197FF",error:"#FF908B",latent:"#B5A4FF",text:"#7AD9B1",model:"#83D6EA"
});
export const font='Inter, system-ui, -apple-system, "Segoe UI", sans-serif';
export const metrics=Object.freeze({unit:4,radius:6,control:32,icon:24,width:300,body:12,title:13});
export const ports=Object.freeze({
    IMAGE:palette.focus,LATENT:palette.latent,STRING:palette.text,MODEL:palette.model,
    INT:palette.gold,FLOAT:palette.gold,NUMBER:palette.gold,
    CLIP:null,VAE:null,CONDITIONING:null,MASK:null // use the active ComfyUI type palette
});
const vars=Object.entries(palette).map(([k,v])=>"--mx-"+k+":"+v).join(";");
const css=`
:host{ ${vars}; --unit:${metrics.unit}px;--control:${metrics.control}px;--radius:${metrics.radius}px;
    --font:${font};--mono:ui-monospace,SFMono-Regular,Consolas,monospace;
    container-type:inline-size;color-scheme:dark;min-width:0;isolation:isolate }
*{box-sizing:border-box;scrollbar-color:var(--mx-edge) transparent;scrollbar-width:thin}
[hidden]{display:none!important}
main,dialog,:host([data-mx="browser"]) section{
    font:400 ${metrics.body}px/1.4 var(--font);color:var(--mx-label);background:var(--mx-surface);
    border:0;border-radius:12px;padding:12px;gap:8px;overscroll-behavior:contain;overflow:auto}
main,:host([data-mx="browser"]) section{min-width:0;max-height:100%}
main.compact-loader{bottom:auto;height:auto;max-height:none;overflow:visible;padding-block:8px}
dialog{border:1px solid var(--mx-line);max-width:96vw;max-height:94dvh}
dialog::backdrop{background:rgb(18 18 18 / 76%)}
header,nav,footer,.bar,.actions,.line,.tags,.route,.field{gap:8px;flex-wrap:wrap;min-width:0;flex-shrink:0}
header strong,header small,strong,b{font:600 12px/1.4 var(--font);letter-spacing:normal;color:var(--mx-white)}
label{font:500 12px/1.4 var(--font);color:var(--mx-label);min-width:0}
small,output,#count,#dims,#res,#note,#status,#message{font-size:11px;line-height:1.4}
small,output,#count,#dims,#res{color:var(--mx-muted)}
button,input,select,textarea{font:400 12px/1.4 var(--font);border-radius:var(--radius);min-width:0;
    max-width:100%;accent-color:var(--mx-gold);color:var(--mx-white);transition:background-color .14s,border-color .14s,color .14s}
button:not(.switch),select,input:not([type=checkbox]):not([type=range]):not([type=file]){
    min-height:var(--control);padding:4px 8px}
button,select{font-weight:500;cursor:pointer}
button:not(.star):not(.icon),select,input:not([type=range]){font-size:12px}
button svg{flex:none;align-self:center}
header strong,header small{white-space:nowrap}
main>header,main>footer,main>nav,main>.row,main>#ratios,main>#summary{flex-shrink:0}
#seed,#secondary{color:var(--mx-white)}
#ratios button{overflow-wrap:normal}
#ratios .shape{flex-shrink:0}
#ratios button[aria-pressed=true] .shape{color:var(--mx-gold)}
:host([data-mx="qwen_image_encoder"]) input[type=number]{width:72px}
:host([data-mx="qwen_image_encoder"]) section label{flex:none}
:host([data-mx="qwen_image_encoder"]) nav{margin:0}
:host([data-mx="qwen_image_encoder"]) nav button{padding-inline:6px}
:host([data-mx="load_image_mini"]) #stage{min-height:64px}
:host([data-mx="seed_controller"]) #recent .recentItem{padding:4px}
:host([data-mx="resolution_manager"]) .saved{flex-wrap:wrap}
:host([data-mx="resolution_manager"]) .size{min-width:116px}
:host([data-mx="resolution_manager"]) .saved small{white-space:nowrap}
:host([data-mx="resolution_manager"]) #profileBox{flex-basis:136px}
:host([data-mx="smart_prompt"]) #panel>header{gap:4px}
:host([data-mx="smart_prompt"]) #panel>nav button{padding-inline:6px}
:host([data-mx="smart_prompt"]) #panel>nav{gap:4px}
:host([data-mx="smart_prompt"]) #panel>nav select{min-width:88px;width:100px;color:var(--mx-label)}
button{background:var(--mx-header);border:1px solid var(--mx-line);overflow-wrap:anywhere}
input:not([type=checkbox]):not([type=range]),textarea,select{
    background:var(--mx-canvas);border:1px solid var(--mx-edge);color:var(--mx-white)}
textarea{padding:12px;white-space:pre-wrap;overflow-wrap:anywhere;overflow:auto;overscroll-behavior:contain;user-select:text}
::placeholder{color:var(--mx-muted)}
input[type=number],#seed,#secondary,#coords input,#measure,#hex,#percent{font-family:var(--mono);font-variant-numeric:tabular-nums}
input[type=number]{text-align:right}
input[type=range]{min-width:64px;min-height:24px;accent-color:var(--mx-gold);cursor:ew-resize}
input[type=checkbox]{flex:none;width:14px;height:14px;accent-color:var(--mx-blue)}
button:hover:not(:disabled),select:hover{background:var(--mx-line);border-color:var(--mx-edge);color:var(--mx-white)}
button:active:not(:disabled){background:var(--mx-canvas)}
:is(button,input,select,textarea):focus-visible{outline:2px solid var(--mx-focus);outline-offset:-2px}
:is(input,textarea):invalid,[aria-invalid=true]{border-color:var(--mx-error)!important}
:is(button,select,input,textarea):disabled{opacity:.48;cursor:default}
button:is([aria-pressed=true],.active,.on):not(.star),button:is(#start,#upload,#apply,#full,#new,#store,#save,#add,.add),
.row.active,.entry.active,.card.checked,#power[aria-checked=true],.switch[aria-checked=true]{
    background:var(--mx-blue);border-color:var(--mx-blue);color:var(--mx-white)}
button:is(#start,#upload,#apply,#full,#new,#store,#save,#add,.add):hover:not(:disabled){border-color:var(--mx-focus)}
:is(.row,.entry).active :is(.pick,small,.title,.title small){color:var(--mx-white)}
:is(.row,.entry).active .pick{background:transparent}
button.star[aria-pressed=true],.warn,#hint,#zoom,#measure,.shape{color:var(--mx-gold)}
.error,#status.error,#note.error,#message.error{color:var(--mx-error)}
#stage,canvas,#paper,.preview{border-radius:var(--radius)}
#stage,canvas{background:repeating-conic-gradient(var(--mx-canvas) 0 25%,var(--mx-header) 0 50%) 0/20px 20px}
#filename,.caption,.name,.title,.pick,.file span,.size{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#list,#items,#sizes,#results,.files{min-width:0;overscroll-behavior:contain}
#ratios{grid-template-columns:repeat(auto-fit,minmax(min(76px,100%),1fr))}
#ratios button{min-height:40px;height:auto}
:host([data-mx="lora"]) .row{gap:4px;flex-wrap:wrap}
:host([data-mx="lora"]) .name{min-width:72px;flex:1 1 72px}
:host([data-mx="lora"]) .icon{padding:4px;min-width:24px}
:host([data-mx="image_viewer"]) dialog{max-width:100vw;max-height:100dvh;padding:0;border:0}
:host([data-mx="image_viewer"]) aside{gap:4px}
:host([data-mx="image_viewer"]) aside button{padding:2px}
:host([data-mx="image_viewer"]) aside img{object-fit:contain;background:var(--mx-canvas)}
:host([data-mx="image_viewer"]) main{padding-inline:0}
:host([data-mx="image_viewer"]) :is(nav,footer,aside){padding-inline:8px}
:host([data-mx="qwen_image_encoder"]) main{display:flex;flex-direction:column}
:host([data-mx="qwen_image_encoder"]) section{gap:8px;flex-wrap:wrap;margin:0;flex:none}
:host([data-mx="qwen_image_encoder"]) textarea{flex:1 0 84px;resize:vertical}
:host([data-mx="qwen_image_encoder"]) textarea:disabled{flex:0 0 40px;min-height:40px;padding:8px}
:host([data-mx="qwen_image_encoder"]) section select{flex:1 1 100px}
:host([data-mx="seed_controller"]) #seed{flex:1 1 148px}
:host([data-mx="smart_prompt"]) textarea{font-family:var(--font)}
:host([data-mx="resolution_manager"]) .row{flex-wrap:wrap;gap:8px}
:host([data-mx="resolution_manager"]) .row label{flex:1 1 80px}
@container (max-width: 420px){
    header,nav,footer,.bar,.actions,.line{gap:4px}
    button:not(.switch),select{padding-inline:6px}
    input[type=search]{flex:1 1 112px}
    .data,.route,.saved{flex-wrap:wrap}
}
@container (max-width: 340px){
    nav input[type=search]{flex-basis:100%}
    #recent{grid-template-columns:repeat(2,minmax(0,1fr))}
    #coords{flex-wrap:wrap}
    :host([data-mx="qwen_image_encoder"]) section select{flex-basis:112px}
}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
`;
const mounted=new WeakSet();
let sheet;
export function mxPanel(root,kind){
    if(!root?.host||mounted.has(root))return;
    root.host.dataset.mx=kind;
    if("adoptedStyleSheets" in root && typeof CSSStyleSheet.prototype.replaceSync==="function"){
        if(!sheet){sheet=new CSSStyleSheet();sheet.replaceSync(css)}
        root.adoptedStyleSheets=[...root.adoptedStyleSheets,sheet];
    }else{
        const style=document.createElement("style");style.textContent=css;root.append(style);
    }
    for(const type of ["copy","cut","paste","keydown","keyup","wheel","pointerdown","mousedown","dblclick"])
        root.addEventListener(type,e=>e.stopPropagation());
    mounted.add(root);
}
