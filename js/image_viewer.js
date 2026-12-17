import { mxPanel } from "./mx/theme.js";
import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const ID="MintxmaxImageViewer";
const valid=f=>f && typeof f.filename==="string" && ["temp","output"].includes(f.type);
const key=f=>JSON.stringify([f.type,f.subfolder||"",f.filename]);
function url(f,thumb=false){
    const q=new URLSearchParams({filename:f.filename,subfolder:f.subfolder||"",type:f.type});
    if(thumb) q.set("preview","webp;65");
    return api.apiURL("/view?"+q);
}

function viewer(node){
    const host=document.createElement("div");
    host.style.cssText="width:100%;height:100%;min-height:0";
    const root=host.attachShadow({mode:"open"});
    root.innerHTML=`<style>
    *{box-sizing:border-box}main{height:100%;min-height:0;padding:8px;background:var(--mx-canvas);color:var(--mx-label);
      font:12px/1.3 var(--font);border-radius:10px;display:flex;flex-direction:column;gap:8px}
    nav,footer{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    button{cursor:pointer;font:inherit;background:var(--mx-line);color:inherit;border:1px solid var(--mx-line);
      border-radius:6px;padding:5px 8px}button:hover,button.on{border-color:var(--mx-gold);color:var(--mx-gold)}
    button:disabled{opacity:.4;cursor:default}b{font-weight:550;color:var(--mx-gold)}
    #viewport{position:relative;flex:1 1 0;min-height:70px;overflow:hidden;min-width:0;
      background:var(--mx-surface);cursor:grab;touch-action:none;user-select:none}
    #viewport img{position:absolute;top:0;left:0;display:block;max-width:none;max-height:none;pointer-events:none}
    #viewport:active{cursor:grabbing}#viewport.pick{cursor:crosshair}
    output{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:70px}
    aside{display:flex;gap:8px;overflow-x:auto;flex:none;scrollbar-width:thin}
    aside button{flex:none;padding:2px;line-height:0}aside img{width:44px;height:38px;object-fit:cover;border-radius:4px}
    i{display:inline-block;width:11px;height:11px;
      border:1px solid var(--mx-edge);vertical-align:middle}dialog{padding:0;border:0;width:100vw;height:100vh;
      max-height:none;max-width:none;background:var(--mx-canvas)}dialog::backdrop{background:var(--mx-canvas)}
    [hidden]{display:none!important}</style>
    <main>
      <nav><button id="fit">Fit</button><button id="actual">1:1</button><b id="zoom">—</b>
        <output id="dims">Run to preview</output><button id="expand">Full screen</button></nav>
      <div id="viewport" role="img" aria-label="Wheel to zoom, drag to pan, double-click to fit"></div>
      <aside aria-label="Recent results"></aside>
      <footer><button id="pick">Pick</button><button id="hex" title="Copy colour"><i></i> <span>HEX</span></button>
        <output id="info" role="status">Wheel zoom · drag to pan</output>
        <button id="copy">Copy PNG</button><button id="save">Download</button></footer>
    </main><dialog></dialog>`;
    const get=s=>root.querySelector(s), el=id=>get("#"+id);
    const main=get("main"), dialog=get("dialog"), viewport=el("viewport");
    for(const type of ["pointerdown","pointerup","mousedown","click","dblclick","wheel","keydown","keyup","copy","cut","paste"])
        root.addEventListener(type,e=>e.stopPropagation());
    const say=s=>{el("info").textContent=s;el("info").title=s};
    const pixel=document.createElement("canvas");pixel.width=pixel.height=1;
    const sample=pixel.getContext("2d",{willReadFrequently:true});
    let frames=[],index=0,img=null,serial=0;
    let zoom=1,x=0,y=0,fit=true,drag=null,picking=false,hex="",disposed=false;
    function draw(){
        const w=viewport.clientWidth,h=viewport.clientHeight;
        if(!img||!w||!h)return;
        if(fit){
            zoom=Math.min(w/img.naturalWidth,h/img.naturalHeight);
            x=(w-zoom*img.naturalWidth)/2;y=(h-zoom*img.naturalHeight)/2;
        }
        el("zoom").textContent=Math.round(zoom*1000)/10+"%";
        // Keep the decoded original in the DOM, including when graph zoom changes.
        img.style.width=img.naturalWidth*zoom+"px";
        img.style.height=img.naturalHeight*zoom+"px";
        img.style.transform="translate("+x+"px,"+y+"px)";
    }
    const observer=new ResizeObserver(draw);observer.observe(viewport);
    function point(e){
        const r=viewport.getBoundingClientRect();
        return [(e.clientX-r.left)*viewport.clientWidth/r.width,(e.clientY-r.top)*viewport.clientHeight/r.height];
    }
    function scaleAt(value,u,v){
        const next=Math.max(.001,Math.min(64,value));
        x=u-(u-x)*next/zoom;y=v-(v-y)*next/zoom;zoom=next;fit=false;draw();
    }
    viewport.onwheel=e=>{
        e.preventDefault();e.stopPropagation();
        if(img)scaleAt(zoom*Math.exp(-Math.sign(e.deltaY)*.16),...point(e));
    };
    el("actual").onclick=()=>scaleAt(1,viewport.clientWidth/2,viewport.clientHeight/2);
    viewport.ondblclick=el("fit").onclick=()=>{fit=true;draw()};
    function setPick(on){
        picking=on;viewport.classList.toggle("pick",on);el("pick").classList.toggle("on",on);
        if(on)say("Click a result pixel");
    }
    el("pick").onclick=()=>setPick(!picking);
    viewport.onpointerdown=e=>{
        if(!img||e.button!==0)return;
        const [u,v]=point(e);
        if(picking){
            const a=Math.floor((u-x)/zoom),b=Math.floor((v-y)/zoom);
            if(a<0||b<0||a>=img.naturalWidth||b>=img.naturalHeight)return;
            sample.clearRect(0,0,1,1);sample.drawImage(img,a,b,1,1,0,0,1,1);
            const rgb=sample.getImageData(0,0,1,1).data.slice(0,3);
            hex="#"+Array.from(rgb,c=>c.toString(16).padStart(2,"0")).join("").toUpperCase();
            get("i").style.background=hex;get("span").textContent=hex;say("RGB "+rgb.join(", "));return;
        }
        drag={id:e.pointerId,u,v,x,y};viewport.setPointerCapture(e.pointerId);
    };
    viewport.onpointermove=e=>{
        if(!drag||drag.id!==e.pointerId)return;
        const [u,v]=point(e);
        fit=false;x=drag.x+u-drag.u;y=drag.y+v-drag.v;
        draw();
    };
    viewport.onlostpointercapture=viewport.onpointercancel=viewport.onpointerup=()=>{drag=null};
    el("hex").onclick=async()=>{
        if(!hex)return;
        try{await navigator.clipboard.writeText(hex);say("Colour copied")}catch{say(hex)}
    };
    el("expand").onclick=()=>{
        if(dialog.open){dialog.close();return}
        dialog.append(main);dialog.showModal();el("expand").textContent="Exit";
    };
    dialog.onclose=()=>{root.insertBefore(main,dialog);el("expand").textContent="Full screen";draw()};
    function enable(yes){for(const id of ["save","copy","pick","actual"])el(id).disabled=!yes}
    async function select(i){
        const id=++serial;index=i;viewport.replaceChildren();img=null;drag=null;fit=true;setPick(false);enable(false);draw();
        node.properties.mxIndex=i;
        Array.from(get("aside").children).forEach((b,j)=>b.classList.toggle("on",j===i));
        el("dims").textContent=frames.length?"Loading…":"Run to preview";el("zoom").textContent="—";
        if(!frames[i])return;
        const next=new Image();next.src=url(frames[i]);
        try{
            await next.decode();
            if(disposed||id!==serial)return;
            img=next;img.draggable=false;img.alt=frames[i].filename;
            viewport.append(img);enable(true);
            el("dims").textContent=img.naturalWidth+" × "+img.naturalHeight+" · "+(i+1)+"/"+frames.length;
            say(frames[i].filename);draw();
        }catch{if(id===serial){el("dims").textContent="Unavailable";say("File missing · run again")}}
    }
    function history(list,i=0){
        frames=list;node.properties.mxFrames=list;
        const strip=get("aside");strip.replaceChildren();
        frames.forEach((f,j)=>{
            const b=document.createElement("button"),thumb=new Image();
            thumb.loading="lazy";thumb.alt=String(j+1);thumb.src=url(f,true);
            b.title=f.filename;b.onclick=()=>select(j);b.append(thumb);strip.append(b);
        });
        strip.scrollLeft=0;select(frames[i]?i:0);
    }
    function restore(){
        const list=node.properties.mxFrames;
        history(Array.isArray(list)?list.filter(valid):[],node.properties.mxIndex);
    }
    el("save").onclick=()=>{
        if(!img)return;
        const a=document.createElement("a");a.href=url(frames[index]);a.download=frames[index].filename;
        main.append(a);a.click();a.remove();
    };
    el("copy").onclick=async()=>{
        if(!img)return;
        try{
            if(!navigator.clipboard?.write||!globalThis.ClipboardItem)throw Error("Clipboard unavailable");
            const data=fetch(img.src).then(r=>{if(!r.ok)throw Error();return r.blob()});
            await navigator.clipboard.write([new ClipboardItem({"image/png":data})]);say("Result copied");
        }catch{say("Clipboard blocked · download instead")}
    };
    mxPanel(root,"image_viewer");
    node.addDOMWidget("viewer","MINTXMAX_VIEWER",host,{serialize:false,hideOnZoom:false,getMinHeight:()=>300});
    const execute=node.onExecuted,configure=node.onConfigure,remove=node.onRemoved;
    node.onExecuted=function(message){
        const result=execute?.apply(this,arguments);
        const incoming=message?.mintxmax_frames?.filter(valid);
        if(incoming?.length){
            const ids=new Set(incoming.map(key));
            history([...incoming,...frames.filter(f=>!ids.has(key(f))).slice(0,24)]);
        }
        return result;
    };
    node.onConfigure=function(){const result=configure?.apply(this,arguments);restore();return result};
    node.onRemoved=function(){
        disposed=true;observer.disconnect();if(dialog.open)dialog.close();
        return remove?.apply(this,arguments);
    };
    restore();
    node.setSize([Math.max(480,node.size[0]),Math.max(510,node.size[1])]);
}
app.registerExtension({name:"Mintxmax.ImageViewer",nodeCreated(node){
    if(node.comfyClass===ID)viewer(node);
}});
