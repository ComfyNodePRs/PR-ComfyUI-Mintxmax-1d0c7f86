import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";
import { mxPanel, palette } from "./mx/theme.js";

const ID="MintxmaxProductIdentityRestore";
const rect=(a,b,c,d)=>[[a,b],[c,b],[c,d],[a,d]];
const defaults=()=>({enabled:false,source:rect(0,0,1,1),target:rect(.33,.35,.67,.65),
    surface:"Flat",mesh:false,curve:.65,bow:0,taper:.12,light:.35,shine:.15,feather:.015,revision:0});
const clamp=v=>Math.max(0,Math.min(1,v));
const mix=(p,q)=>p.map((v,i)=>(v+q[i])/2);
function toggleMesh(s){
    const [a,b,c,d]=s.target;
    s.target=s.mesh?[0,2,8,6].map(i=>s.target[i]):
        [a,mix(a,b),b,mix(a,d),mix(mix(a,c),mix(b,d)),mix(b,c),d,mix(d,c),c];
    s.mesh=!s.mesh;
}

function panel(node,name){
    const host=document.createElement("div"),root=host.attachShadow({mode:"open"});
    host.style.cssText="width:100%;height:100%;pointer-events:auto";
    root.innerHTML=`<style>
    main{height:100%;display:flex;flex-direction:column}
    nav,header,footer{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    b,small{flex:1}#edit,#apply{background:var(--mx-blue);color:white}
    #thumb{width:100%;flex:1;min-height:65px;object-fit:contain;background:var(--mx-canvas)}
    dialog[open]{display:flex;flex-direction:column;width:100vw;height:100dvh;max-width:100vw;max-height:100dvh;margin:0}
    article{display:flex;flex:1;min-height:220px;gap:12px}
    figure{flex:1;min-width:0;margin:0;display:flex;flex-direction:column;gap:4px}
    canvas{flex:1;min-height:0;height:0;width:100%;background:var(--mx-canvas);touch-action:none;cursor:crosshair}
    #controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px}
    #controls label{display:grid;grid-template-columns:1fr auto;gap:4px}input[type=range]{width:100%;grid-column:1/-1}
    output{color:var(--mx-gold)}#note{overflow-wrap:anywhere}
    @media(max-width:720px){article{flex-direction:column;min-height:460px}}
    </style>
    <main>
      <header><b>Label restoration</b><label><input type="checkbox" id="enabled"> Apply</label></header>
      <img id="thumb" alt="Queue once to load the product and photo">
      <small id="note">Queue once, then align the label.</small>
      <nav><button id="edit" disabled>Open editor</button><button id="refresh">Refresh</button></nav>
    </main>
    <dialog>
      <header><b>Product Identity Restore</b><button id="whole">Whole source</button>
        <button id="reset">Reset placement</button><button id="mesh">Mesh</button>
        <select id="surface"><option>Flat</option><option>Cylinder</option><option>Tapered</option></select>
        <button id="guides">Hide guides</button><button id="cancel">Cancel</button><button id="apply">Apply &amp; close</button>
      </header>
      <article>
        <figure><figcaption id="sourceName">Source · select the label</figcaption><canvas id="source"></canvas></figure>
        <figure><figcaption>Photo · align the same corners</figcaption><canvas id="target"></canvas></figure>
      </article>
      <div id="controls"></div>
      <footer><small id="status" role="status"></small>
        <label>Before <input id="split" type="range" min="0" max="100" value="0"> After</label>
      </footer>
    </dialog>`;
    mxPanel(root,"product_restore");
    const $=id=>root.getElementById(id),dialog=root.querySelector("dialog");
    let saved=defaults(),draft=null,token="",images={},guides=true,drag=null,seq=0,timer,job,removed=false;
    const status=t=>{$("status").textContent=t};
    const help="Drag matching corners clockwise from top left. Queue again after applying.";
    function save(){
        $("enabled").checked=saved.enabled;
        $("note").textContent=saved.enabled?"Placement active · queue to render":"Original photo · queue once to edit";
        node.graph?.change?.();node.setDirtyCanvas?.(true,true);
    }
    const widget=node.addDOMWidget(name,"MINTXMAX_RESTORE",host,{
        socketless:true,serialize:true,hideOnZoom:false,getMinHeight:()=>185,
        getValue:()=>JSON.stringify(saved),
        setValue(v){
            if(!v)return;
            saved={...defaults(),...(typeof v==="string"?JSON.parse(v):v)};
            $("enabled").checked=saved.enabled;
        }
    });
    async function getImage(kind,signal){
        const res=await api.fetchApi("/mintxmax/product/preview",{
            method:"POST",headers:{"Content-Type":"application/json"},signal,
            body:JSON.stringify({token,kind,settings:kind==="result"?draft:undefined})});
        if(!res.ok)throw Error(await res.text()||"Preview unavailable");
        const url=URL.createObjectURL(await res.blob()),img=new Image();
        try{img.src=url;await img.decode();return img}finally{URL.revokeObjectURL(url)}
    }
    function bounds(id){
        const c=$(id),im=images[id],z=Math.min(c.clientWidth/im.naturalWidth,c.clientHeight/im.naturalHeight);
        const w=z*im.naturalWidth,h=z*im.naturalHeight;
        return {x:(c.clientWidth-w)/2,y:(c.clientHeight-h)/2,w,h};
    }
    function draw(id){
        if(!draft||!images[id]||!dialog.open)return;
        const c=$(id),ctx=c.getContext("2d"),d=window.devicePixelRatio||1;
        const {x,y,w,h}=bounds(id);
        if(!w||!h)return;
        c.width=Math.round(c.clientWidth*d);c.height=Math.round(c.clientHeight*d);
        ctx.scale(d,d);ctx.translate(x,y);ctx.drawImage(images[id],0,0,w,h);
        if(id==="target"&&images.result){
            const t=w*Number($("split").value)/100;
            ctx.save();ctx.beginPath();ctx.rect(t,0,w-t,h);ctx.clip();
            ctx.drawImage(images.result,0,0,w,h);ctx.restore();
            if(t>0&&t<w){ctx.fillStyle=palette.white;ctx.fillRect(t,0,1.5,h)}
        }
        if(!guides)return;
        const pts=draft[id].map(([u,v])=>[u*w,v*h]);
        const lines=pts.length===4?[[0,1,2,3,0]]:[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8]];
        ctx.strokeStyle=palette.gold;ctx.lineWidth=1.5;
        for(const line of lines){
            ctx.beginPath();ctx.moveTo(...pts[line[0]]);
            for(const j of line.slice(1))ctx.lineTo(...pts[j]);ctx.stroke();
        }
        pts.forEach(([u,v],i)=>{
            ctx.fillStyle=i===0?palette.gold:palette.blue;ctx.beginPath();
            ctx.arc(u,v,6,0,Math.PI*2);ctx.fill();ctx.stroke();
        });
    }
    const redraw=()=>{draw("source");draw("target")};
    function stop(){seq++;clearTimeout(timer);job?.abort()}
    function preview(){
        stop();const current=seq;
        images.result=null;redraw();$("apply").disabled=true;status("Rendering preview…");
        timer=setTimeout(async()=>{
            job=new AbortController();
            try{
                const result=await getImage("result",job.signal);
                if(current!==seq||!draft)return;
                images.result=result;draw("target");$("apply").disabled=false;status(help);
            }catch(e){if(current===seq)status(e.message)}
        },170);
    }
    const observer=new ResizeObserver(redraw);
    for(const id of ["source","target"]){
        const c=$(id);observer.observe(c);
        function pointer(e){
            const r=c.getBoundingClientRect(),{x,y,w,h}=bounds(id);
            return [(e.clientX-r.left-x)/w,(e.clientY-r.top-y)/h,w,h];
        }
        c.onpointerdown=e=>{
            if(!guides||!draft||e.button!==0)return;
            const [u,v,w,h]=pointer(e);
            const dist=draft[id].map(([a,b])=>Math.hypot((u-a)*w,(v-b)*h));
            const nearest=Math.min(...dist);
            if(nearest>28)return;
            drag={id,pointer:e.pointerId,i:dist.indexOf(nearest)};c.setPointerCapture(e.pointerId);
        };
        c.onpointermove=e=>{
            if(!drag||drag.id!==id||drag.pointer!==e.pointerId)return;
            const [u,v]=pointer(e);draft[id][drag.i]=[clamp(u),clamp(v)];preview();
        };
        c.onpointerup=c.onpointercancel=c.onlostpointercapture=()=>{drag=null};
    }
    const sliders=[];
    for(const [key,label,min,max] of [["curve","Curvature",0,100],["bow","Vertical bend",-30,30],
        ["taper","Taper",-40,40],["light","Shading",0,100],["shine","Highlights",0,100],["feather","Feather",0,20]]){
        const line=document.createElement("label"),out=document.createElement("output"),input=document.createElement("input");
        line.textContent=label;input.type="range";input.min=min;input.max=max;input.step=1;
        line.append(out,input);$("controls").append(line);
        input.oninput=()=>{draft[key]=Number(input.value)/100;out.value=input.value+"%";preview()};
        sliders.push(()=>{line.hidden=key==="taper"?draft.surface!=="Tapered":
            (key==="curve"||key==="bow")&&draft.surface==="Flat";
            input.value=Math.round(draft[key]*100);out.value=input.value+"%"});
    }
    function sync(){
        $("surface").value=draft.surface;$("mesh").classList.toggle("on",draft.mesh);
        $("guides").textContent=guides?"Hide guides":"Show guides";
        sliders.forEach(fn=>fn());preview();
    }
    $("whole").onclick=()=>{draft.source=defaults().source;sync()};
    $("reset").onclick=()=>{draft.target=defaults().target;draft.mesh=false;sync()};
    $("mesh").onclick=()=>{toggleMesh(draft);sync()};
    $("guides").onclick=()=>{guides=!guides;$("guides").textContent=guides?"Hide guides":"Show guides";redraw()};
    $("surface").onchange=()=>{draft.surface=$("surface").value;sync()};
    $("split").oninput=()=>draw("target");
    $("edit").onclick=()=>{
        if(!images.source||!images.target)return;
        draft=structuredClone(saved);draft.enabled=true;guides=true;$("split").value=0;
        dialog.showModal();sync();
    };
    $("apply").onclick=()=>{saved=draft;save();dialog.close()};
    $("cancel").onclick=()=>dialog.close();
    dialog.onclose=()=>{stop();draft=null;drag=null;images.result=null};
    $("enabled").onchange=()=>{saved.enabled=$("enabled").checked;save()};
    $("refresh").onclick=()=>{saved.revision++;save();$("note").textContent="Queue again to refresh previews."};
    const execute=node.onExecuted,remove=node.onRemoved;
    node.onExecuted=function(msg){
        const old=execute?.apply(this,arguments);
        if(!msg?.mx_restore?.[0])return old;
        if(dialog.open)dialog.close();
        stop();token=msg.mx_restore[0];const current=token;
        $("edit").disabled=true;$("note").textContent="Loading previews…";
        $("sourceName").textContent=msg.mx_art?.[0]?"Artwork · select print area":"Product · select label";
        Promise.all([getImage("source"),getImage("photo")]).then(([source,target])=>{
            if(removed||token!==current)return;
            images={source,target};target.id="thumb";target.alt="Original generated photo";
            $("thumb").replaceWith(target);$("edit").disabled=false;
            $("note").textContent=saved.enabled?"Restored · inspect in Image Viewer":"Ready · open editor to align";
        }).catch(e=>{if(!removed&&token===current)$("note").textContent=e.message});
        return old;
    };
    node.onRemoved=function(){
        removed=true;stop();observer.disconnect();if(dialog.open)dialog.close();
        return remove?.apply(this,arguments);
    };
    return {widget,minWidth:340,minHeight:185};
}
app.registerExtension({
    name:"Mintxmax.ProductIdentityRestore",
    getCustomWidgets(){return {MINTXMAX_RESTORE:panel}},
    nodeCreated(node){if(node.comfyClass===ID)node.setSize([Math.max(390,node.size[0]),Math.max(360,node.size[1])])}
});
