import { mxPanel, palette } from "./mx/theme.js";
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
    nav,footer,section{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    button,select{cursor:pointer;font:inherit;background:var(--mx-line);color:inherit;border:1px solid var(--mx-line);
      border-radius:6px;padding:5px 8px}button:hover,button.on,select{border-color:var(--mx-gold);color:var(--mx-gold)}
    button:disabled{opacity:.4;cursor:default}b{font-weight:550;color:var(--mx-gold)}
    canvas{width:100%;height:0;flex:1;min-height:70px;border-radius:6px;cursor:grab;touch-action:none;
      background:repeating-conic-gradient(var(--mx-surface) 0% 25%,var(--mx-header) 0% 50%) 0/20px 20px}
    canvas:active{cursor:grabbing}canvas.pick{cursor:crosshair}
    output{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:70px}
    aside{display:flex;gap:8px;overflow-x:auto;flex:none;scrollbar-width:thin}
    aside button{flex:none;padding:2px;line-height:0}aside img{width:44px;height:38px;object-fit:cover;border-radius:4px}
    input[type=range]{flex:1;width:74px;accent-color:var(--mx-gold)}i{display:inline-block;width:11px;height:11px;
      border:1px solid var(--mx-edge);vertical-align:middle}dialog{padding:0;border:0;width:100vw;height:100vh;
      max-height:none;max-width:none;background:var(--mx-canvas)}dialog::backdrop{background:var(--mx-canvas)}
    [hidden]{display:none!important}</style>
    <main>
      <nav><button id="fit">Fit</button><button id="actual">1:1</button><b id="zoom">—</b>
        <output id="dims">Run to preview</output><button id="expand">Full screen</button></nav>
      <canvas aria-label="Wheel to zoom, drag to pan, double-click to fit"></canvas>
      <section><button id="pin" title="Use the selected result as reference A">Pin A</button>
        <button id="file">Reference…</button><input id="open" hidden type="file" accept="image/png,image/jpeg,image/webp">
        <select id="mode" aria-label="Compare with A"><option>Solo</option><option>Split</option><option>Overlay</option></select>
        <input aria-label="Divider or reference opacity" type="range" min="0" max="100" value="50" id="mix" hidden>
        <button id="clear" hidden>Unpin</button></section>
      <aside aria-label="Recent results"></aside>
      <footer><button id="pick">Pick</button><button id="hex" title="Copy colour"><i></i> <span>HEX</span></button>
        <output id="info" role="status">Wheel zoom · drag to pan</output>
        <button id="copy">Copy PNG</button><button id="save">Download</button></footer>
    </main><dialog></dialog>`;
    const get=s=>root.querySelector(s), el=id=>get("#"+id);
    const main=get("main"), dialog=get("dialog"), canvas=get("canvas"), ctx=canvas.getContext("2d");
    for(const type of ["pointerdown","pointerup","mousedown","click","dblclick","wheel","keydown","keyup","copy","cut","paste"])
        root.addEventListener(type,e=>e.stopPropagation());
    const say=s=>{el("info").textContent=s;el("info").title=s};
    const pixel=document.createElement("canvas");pixel.width=pixel.height=1;
    const sample=pixel.getContext("2d",{willReadFrequently:true});
    let frames=[],index=0,img=null,ref=null,refUrl="",serial=0,refSerial=0;
    let zoom=1,x=0,y=0,fit=true,drag=null,picking=false,hex="",disposed=false;
    function draw(){
        const w=canvas.clientWidth,h=canvas.clientHeight;
        if(!w||!h)return;
        const dpr=window.devicePixelRatio||1;
        const width=Math.round(w*dpr),height=Math.round(h*dpr);
        if(canvas.width!==width)canvas.width=width;
        if(canvas.height!==height)canvas.height=height;
        ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
        if(!img)return;
        if(fit){
            zoom=Math.min(w/img.naturalWidth,h/img.naturalHeight);
            x=(w-zoom*img.naturalWidth)/2;y=(h-zoom*img.naturalHeight)/2;
        }
        el("zoom").textContent=Math.round(zoom*1000)/10+"%";
        ctx.imageSmoothingEnabled=zoom<1;
        const iw=img.naturalWidth*zoom,ih=img.naturalHeight*zoom;
        ctx.drawImage(img,x,y,iw,ih);
        const mode=el("mode").value;
        if(!ref||mode==="Solo")return;
        const fraction=Number(el("mix").value)/100,divider=fraction*w;
        const scale=Math.min(iw/ref.naturalWidth,ih/ref.naturalHeight);
        const rw=ref.naturalWidth*scale,rh=ref.naturalHeight*scale;
        ctx.save();
        if(mode==="Split"){
            ctx.beginPath();ctx.rect(0,0,divider,h);ctx.clip();ctx.clearRect(0,0,w,h);
        }else ctx.globalAlpha=fraction;
        ctx.drawImage(ref,x+(iw-rw)/2,y+(ih-rh)/2,rw,rh);ctx.restore();
        if(mode==="Split"){ctx.fillStyle=palette.gold;ctx.fillRect(divider-1,0,2,h)}
    }
    const observer=new ResizeObserver(draw);observer.observe(canvas);
    function point(e){
        const r=canvas.getBoundingClientRect();
        return [(e.clientX-r.left)*canvas.clientWidth/r.width,(e.clientY-r.top)*canvas.clientHeight/r.height];
    }
    function scaleAt(value,u,v){
        const next=Math.max(.001,Math.min(64,value));
        x=u-(u-x)*next/zoom;y=v-(v-y)*next/zoom;zoom=next;fit=false;draw();
    }
    canvas.onwheel=e=>{
        e.preventDefault();e.stopPropagation();
        if(img)scaleAt(zoom*Math.exp(-Math.sign(e.deltaY)*.16),...point(e));
    };
    el("actual").onclick=()=>scaleAt(1,canvas.clientWidth/2,canvas.clientHeight/2);
    canvas.ondblclick=el("fit").onclick=()=>{fit=true;draw()};
    function setPick(on){
        picking=on;canvas.classList.toggle("pick",on);el("pick").classList.toggle("on",on);
        if(on){el("mode").value="Solo";compare();say("Click a result pixel")}
    }
    el("pick").onclick=()=>setPick(!picking);
    canvas.onpointerdown=e=>{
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
        const split=el("mode").value==="Split"&&Math.abs(u-canvas.clientWidth*el("mix").value/100)<12;
        drag={id:e.pointerId,u,v,x,y,split};canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove=e=>{
        if(!drag||drag.id!==e.pointerId)return;
        const [u,v]=point(e);
        if(drag.split)el("mix").value=100*u/canvas.clientWidth;
        else{fit=false;x=drag.x+u-drag.u;y=drag.y+v-drag.v}
        draw();
    };
    canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=()=>{drag=null};
    el("hex").onclick=async()=>{
        if(!hex)return;
        try{await navigator.clipboard.writeText(hex);say("Colour copied")}catch{say(hex)}
    };
    function compare(){
        if(!ref&&el("mode").value!=="Solo"){el("mode").value="Solo";say("Pin A or load a reference")}
        el("clear").hidden=!ref;el("mix").hidden=el("mode").value==="Solo";draw();
    }
    el("mode").onchange=()=>{setPick(false);compare()};el("mix").oninput=draw;
    function pin(image,local=""){
        refSerial++;
        if(refUrl)URL.revokeObjectURL(refUrl);
        refUrl=local;ref=image;setPick(false);
        el("mode").value=ref?"Split":"Solo";el("mix").value=50;compare();
        say(ref?"A on left · result on right":"Reference cleared");
    }
    el("clear").onclick=()=>pin(null);
    el("pin").onclick=()=>{if(img)pin(img)};
    el("file").onclick=()=>el("open").click();
    el("open").onchange=async e=>{
        const file=e.target.files[0];e.target.value="";
        if(!file||!["image/png","image/jpeg","image/webp"].includes(file.type))return;
        const id=++refSerial,local=URL.createObjectURL(file),a=new Image();
        try{
            a.src=local;await a.decode();
            if(id===refSerial&&!disposed){pin(a,local);return}
        }catch{say("Cannot open reference")}
        URL.revokeObjectURL(local);
    };
    el("expand").onclick=()=>{
        if(dialog.open){dialog.close();return}
        dialog.append(main);dialog.showModal();el("expand").textContent="Exit";
    };
    dialog.onclose=()=>{root.insertBefore(main,dialog);el("expand").textContent="Full screen";draw()};
    function enable(yes){for(const id of ["pin","save","copy","pick","actual"])el(id).disabled=!yes}
    async function select(i){
        const id=++serial;index=i;img=null;drag=null;fit=true;setPick(false);enable(false);draw();
        node.properties.mxIndex=i;
        Array.from(get("aside").children).forEach((b,j)=>b.classList.toggle("on",j===i));
        el("dims").textContent=frames.length?"Loading…":"Run to preview";el("zoom").textContent="—";
        if(!frames[i])return;
        const next=new Image();next.src=url(frames[i]);
        try{
            await next.decode();
            if(disposed||id!==serial)return;
            img=next;enable(true);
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
        if(refUrl)URL.revokeObjectURL(refUrl);
        return remove?.apply(this,arguments);
    };
    restore();
    node.setSize([Math.max(480,node.size[0]),Math.max(510,node.size[1])]);
}
app.registerExtension({name:"Mintxmax.ImageViewer",nodeCreated(node){
    if(node.comfyClass===ID)viewer(node);
}});
