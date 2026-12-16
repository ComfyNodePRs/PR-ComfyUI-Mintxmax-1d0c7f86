import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const recentKey = "mintxmax.mini.recent.v1";
const modes = ["Fit", "Fill", "Original"];
const thumbURL = (name,v,large=false) => "/mintxmax/preview?" +
    new URLSearchParams({name, v, large:large?"1":"0"});
function originalURL(path,v) {
    const parts=path.split("/");
    const filename=parts.pop();
    return "/view?"+new URLSearchParams({filename,subfolder:parts.join("/"),type:"input",v});
}
function recents() {
    try {
        const list=JSON.parse(localStorage.getItem(recentKey)||"[]");
        return Array.isArray(list)?list.filter(x=>typeof x==="string").slice(0,24):[];
    } catch { return []; }
}
function remember(path) {
    try {localStorage.setItem(recentKey,JSON.stringify([path,...recents().filter(p=>p!==path)].slice(0,24)));}
    catch { /* Browsing still works without persistent storage. */ }
}
function rectangle(a,b,w,h) {
    const left=Math.min(w-1,Math.floor(Math.min(a[0],b[0])));
    const top=Math.min(h-1,Math.floor(Math.min(a[1],b[1])));
    return [left,top,Math.max(1,Math.ceil(Math.max(a[0],b[0]))-left),
        Math.max(1,Math.ceil(Math.max(a[1],b[1]))-top)];
}
function validCrop(c,w,h) {
    return Array.isArray(c)&&c.length===4&&c.every(Number.isInteger)&&c[0]>=0&&c[1]>=0&&
        c[2]>0&&c[3]>0&&c[0]+c[2]<=w&&c[1]+c[3]<=h;
}
function mini(node,name) {
    const host=document.createElement("div");
    host.style.cssText="position:relative;width:100%;height:100%;min-width:0;pointer-events:auto";
    const root=host.attachShadow({mode:"open"});
    root.innerHTML=`
    <style>
    *{box-sizing:border-box;scrollbar-width:thin;scrollbar-color:#506458 transparent}
    main,dialog{font:12px/1.4 system-ui,sans-serif;color:#eef6f2;color-scheme:dark;background:#171d1a;
       border:1px solid #36463e;border-radius:11px;padding:9px;--mint:#99edca;--muted:#b2bfb8}
    main{position:absolute;inset:0;display:flex;flex-direction:column;gap:7px}
    header,footer,nav,.bar{display:flex;align-items:center;gap:6px}
    header strong{font-size:10px;letter-spacing:1.3px;color:var(--mint);margin-right:auto}
    button,select,input{font:inherit;color:inherit;min-width:0;padding:5px 8px;border:1px solid #394940;
       border-radius:6px;background:#242d28;cursor:pointer}
    button:hover,select:hover{background:#33443b}
    button:disabled{opacity:.46;cursor:default}
    button[aria-pressed=true]{border-color:var(--mint);background:#223f32;color:var(--mint)}
    button:focus-visible,select:focus-visible,input:focus{outline:1px solid var(--mint)}
    .accent{background:var(--mint);color:#10261b;border-color:transparent;font-weight:600}
    .accent:hover{background:#c3ffe6}
    #power{font-size:11px;min-width:44px}
    #stage{position:relative;flex:1;min-height:48px;overflow:auto;overscroll-behavior:contain;border-radius:7px;
      background:repeating-conic-gradient(#202723 0 25%,#19201d 0 50%) 0/18px 18px;display:flex}
    #stage.drag{outline:2px solid var(--mint);outline-offset:-2px}
    #empty{margin:auto;border:1px dashed #60736a;color:var(--muted);background:#1c2420;padding:12px}
    #frame{position:relative;overflow:hidden;flex:none;margin:auto}
    #photo{display:block;position:absolute;max-width:none}
    .off #stage{opacity:.48}
    footer{font-size:11px;color:var(--muted)}
    #filename,.caption{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;flex:1}
    #res{white-space:nowrap;font-variant-numeric:tabular-nums}
    #library{flex:1}
    #status{font-size:11px;color:#ffcc94;overflow-wrap:anywhere}
    dialog{margin:auto;width:min(700px,94vw);max-height:86vh;overflow:auto;padding:15px;overscroll-behavior:contain}
    dialog header{margin-bottom:10px}dialog b,.spacer{margin-right:auto}
    dialog::backdrop{background:#050c09aa}
    .bar{flex-wrap:wrap;margin-bottom:10px}
    #search{background:#101512;cursor:text;flex:1;min-width:120px}
    #results{height:min(54vh,500px);display:grid;grid-template-columns:minmax(0,1fr);gap:6px;
      align-content:start;overflow:auto;overscroll-behavior:contain;padding:2px}
    #results.grid{grid-template-columns:repeat(auto-fill,minmax(114px,1fr))}
    .item{display:flex;gap:8px;align-items:center;padding:5px;text-align:left;min-width:0}
    .item img{width:48px;height:44px;object-fit:contain;border-radius:4px;background:#121714;flex:none}
    .grid .item{flex-direction:column;align-items:stretch}.grid .item img{width:100%;height:104px}
    .caption{font-size:11px}
    #paper{position:relative;width:fit-content;margin:8px auto;overflow:hidden;cursor:crosshair;touch-action:none;user-select:none}
    #source{display:block;max-width:100%;max-height:51vh;pointer-events:none}
    #selection{position:absolute;pointer-events:none;outline:2px solid var(--mint);outline-offset:-2px;box-shadow:0 0 0 100vmax #050b0988}
    #coords{display:flex;gap:7px;flex-wrap:wrap;margin:10px 0}
    #coords label{color:var(--muted);font-size:11px;flex:1;min-width:68px}
    #coords input{width:100%;cursor:text}
    small{color:var(--muted)}
    [hidden]{display:none!important}
    </style>
    <main>
      <header><strong>MINTXMAX</strong><button id="upload">Upload</button>
        <button id="power" role="switch" aria-label="Enable reference"></button>
        <input hidden id="file" type="file" accept=".png,.jpg,.jpeg,.webp"></header>
      <div id="stage"><button id="empty">Drop image or upload</button>
        <div id="frame" hidden><img id="photo" draggable="false" alt=""></div></div>
      <footer><span id="filename">No image selected</span><span id="res" title="Original resolution"></span></footer>
      <nav><button id="library" class="accent">Browse</button>
        <select id="mode" aria-label="Preview mode"><option>Fit</option><option>Fill</option><option>Original</option></select>
        <button id="crop" disabled>Crop</button></nav>
      <div id="status" role="status" hidden></div>
    </main>
    <dialog id="picker">
      <header><b>Reference images</b><small id="count"></small><button id="exit">Close</button></header>
      <div class="bar"><input id="search" type="search" aria-label="Search images" placeholder="Search filename or folder…">
        <button id="recent">Recent</button><button id="grid">Grid</button><button id="list">List</button>
        <button id="refresh" title="Refresh library">↻</button></div>
      <div id="results"></div>
    </dialog>
    <dialog id="editor">
      <header><b>Crop reference</b><button id="cancel">Cancel</button></header>
      <small>Drag a rectangle or enter pixels. The source file stays unchanged.</small>
      <div id="paper"><img id="source" draggable="false" alt="Full source"><div id="selection"></div></div>
      <div id="coords"><label>X<input type="number" id="x"></label><label>Y<input type="number" id="y"></label>
        <label>Width<input type="number" id="w"></label><label>Height<input type="number" id="h"></label></div>
      <footer><button id="reset">Full image</button><span id="output" class="spacer"></span><button class="accent" id="apply">Apply crop</button></footer>
    </dialog>`;
    const $=id=>root.getElementById(id);
    const stage=$("stage"), frame=$("frame"), photo=$("photo"), picker=$("picker"), editor=$("editor");
    const paper=$("paper"), results=$("results"), coords=["x","y","w","h"];
    let image="",crop=null,mode="Fit",grid=true,recent=false,files=[],draft=null,start=null;
    let width=0,height=0,revision=0,scan=0,busy=false,stamp="",disposed=false;
    function status(text=""){$("status").hidden=!text;$("status").textContent=text;}
    function save(){
        node.properties.mxMini={mode,grid};
        node.setDirtyCanvas?.(true,true);node.graph?.change?.();
    }
    function power(){
        const on=node.mode!==4&&node.mode!==2;
        $("power").textContent=on?"On":"Off";
        $("power").setAttribute("aria-pressed",String(on));
        $("power").setAttribute("aria-checked",String(on));
        root.querySelector("main").classList.toggle("off",!on);
    }
    $("power").onclick=()=>{
        const next=node.mode===4||node.mode===2?0:4;
        if(node.changeMode)node.changeMode(next);else node.mode=next;
        power();save();
    };
    function layout(){
        if(!width||!height||frame.hidden)return;
        const [x,y,w,h]=validCrop(crop,width,height)?crop:[0,0,width,height];
        const sw=stage.clientWidth,sh=stage.clientHeight;
        if(!sw||!sh)return;
        const scale=mode==="Original"?1:(mode==="Fill"?Math.max:Math.min)(sw/w,sh/h);
        stage.style.overflow=mode==="Original"?"auto":"hidden";
        const fw=Math.min(sw,w*scale),fh=Math.min(sh,h*scale);
        frame.style.width=(mode==="Original"?w:fw)+"px";
        frame.style.height=(mode==="Original"?h:fh)+"px";
        photo.style.width=width*scale+"px";photo.style.height=height*scale+"px";
        photo.style.left=(-x*scale-(mode==="Fill"?(w*scale-fw)/2:0))+"px";
        photo.style.top=(-y*scale-(mode==="Fill"?(h*scale-fh)/2:0))+"px";
    }
    const resize=new ResizeObserver(layout);
    resize.observe(stage);
    async function preview(){
        const id=++revision;
        width=height=0;frame.hidden=true;$("empty").hidden=false;$("crop").disabled=true;
        $("filename").textContent=image?image.split("/").pop():"No image selected";
        $("filename").title=image;$("res").textContent="";status();
        $("empty").textContent=image?"Loading…":"Drop image or upload";
        if(!image)return;
        try{
            // The shared preview response reports original, orientation-corrected dimensions.
            const full=mode==="Original";
            const res=await api.fetchApi(full?originalURL(image,stamp):thumbURL(image,stamp,true));
            if(!res.ok)throw Error();
            const blob=await res.blob();
            if(disposed||id!==revision)return;
            const url=URL.createObjectURL(blob);
            try{
                photo.src=url;
                await photo.decode();
                if(disposed||id!==revision)return;
                const dims=full?[photo.naturalWidth,photo.naturalHeight]:res.headers.get("X-Mint-Size").split("x").map(Number);
                if(!dims[0]||!dims[1])throw Error();
                [width,height]=dims;
                $("source").src=url;
                await $("source").decode();
            }finally{URL.revokeObjectURL(url);}
            if(disposed||id!==revision)return;
            $("res").textContent=width+" × "+height;
            $("empty").hidden=true;frame.hidden=false;$("crop").disabled=false;
            stage.scrollTop=stage.scrollLeft=0;
            cropLabel();layout();
        }catch{
            if(id===revision){$("empty").textContent="Reselect image";status("File missing or unreadable. Choose another image.");}
        }
    }
    function cropLabel(){
        $("crop").textContent=crop?"Crop •":"Crop";
        $("crop").title=crop?"Output "+crop[2]+" × "+crop[3]:"Crop at source resolution";
        if(crop&&!validCrop(crop,width,height))status("Crop exceeds the source. Reset or redraw it.");
    }
    const widget=node.addDOMWidget(name,"MINTXMAX_MINI_REFERENCE",host,{
        serialize:true,socketless:true,hideOnZoom:false,getMinHeight:()=>198,
        getValue:()=>JSON.stringify({image,crop}),
        setValue(raw){
            const data=typeof raw==="string"?(raw.trim().startsWith("{")?JSON.parse(raw):{image:raw}):raw;
            image=typeof data?.image==="string"?data.image:"";
            crop=Array.isArray(data?.crop)?data.crop.slice():null;
            stamp=files.find(r=>r[0]===image)?.[1]||String(Date.now());
            preview();
        }
    });
    function choose(path){
        widget.value=JSON.stringify({image:path,crop:path===image?crop:null});
        remember(path);save();
    }
    $("mode").onchange=()=>{
        const old=mode;mode=$("mode").value;save();
        if(old==="Original"||mode==="Original")preview();else layout();
    };
    async function upload(file){
        if(!file||busy)return;
        if(!/\.(png|jpe?g|webp)$/i.test(file.name))return status("Choose PNG, JPEG or WebP.");
        busy=true;status("Uploading…");
        const id=revision;
        try{
            const form=new FormData();
            form.append("image",file,file.name);form.append("type","input");form.append("overwrite","false");
            const res=await api.fetchApi("/upload/image",{method:"POST",body:form});
            if(!res.ok)throw Error();
            const result=await res.json();
            if(!result.name)throw Error();
            if(!disposed&&revision===id)choose([result.subfolder,result.name].filter(Boolean).join("/"));
        }catch{status("Upload failed. Check the file or connection.");}
        finally{busy=false;}
    }
    $("upload").onclick=$("empty").onclick=()=>$("file").click();
    $("file").onchange=e=>{upload(e.target.files[0]);e.target.value="";};
    host.ondragover=e=>{e.preventDefault();e.stopPropagation();stage.classList.add("drag");};
    host.ondragleave=()=>stage.classList.remove("drag");
    host.ondrop=node.onDragDrop=e=>{
        stage.classList.remove("drag");
        const file=e.dataTransfer?.files?.[0];if(!file)return false;
        e.preventDefault();e.stopPropagation();upload(file);return true;
    };
    node.onDragOver=e=>Array.from(e.dataTransfer?.types||[]).includes("Files");
    const lazy=new IntersectionObserver(entries=>{
        for(const entry of entries)if(entry.isIntersecting&&results.contains(entry.target)){
            entry.target.src=entry.target.dataset.src;lazy.unobserve(entry.target);
        }
    },{root:results,rootMargin:"120px"});
    function draw(reveal=false){
        lazy.disconnect();results.replaceChildren();results.className=grid?"grid":"";
        for(const [id,value] of [["recent",recent],["grid",grid],["list",!grid]])
            $(id).setAttribute("aria-pressed",String(value));
        const query=$("search").value.trim().toLowerCase();
        const order=recents();
        const shown=files.filter(([p])=>p.toLowerCase().includes(query)&&(!recent||order.includes(p)));
        if(recent)shown.sort((a,b)=>order.indexOf(a[0])-order.indexOf(b[0]));
        $("count").textContent=shown.length+" / "+files.length;
        const group=document.createDocumentFragment();
        let selected;
        for(const [path,version] of shown){
            const item=document.createElement("button"),img=document.createElement("img"),label=document.createElement("span");
            item.className="item";item.title=path;item.dataset.path=path;
            item.setAttribute("aria-pressed",String(path===image));
            if(path===image)selected=item;
            img.alt="";img.decoding="async";img.dataset.src=api.apiURL(thumbURL(path,version));
            label.textContent=grid?path.split("/").pop():path;label.className="caption";
            item.append(img,label);group.append(item);lazy.observe(img);
        }
        results.append(group);
        if(!shown.length)results.textContent=recent?"No recent matches.":"No matching files.";
        results.scrollTop=0;
        if(reveal&&selected)requestAnimationFrame(()=>{
            if(picker.open&&selected.isConnected)selected.scrollIntoView({block:"nearest"});
        });
    }
    async function refresh(){
        const id=++scan;$("count").textContent="Loading…";
        try{
            const r=await api.fetchApi("/mintxmax/images",{cache:"no-store"});
            if(!r.ok)throw Error();
            const rows=await r.json();
            if(id!==scan||!picker.open)return;
            files=rows;draw(true);
            const version=files.find(r=>r[0]===image)?.[1]||"missing";
            if(image&&version!==stamp){stamp=version;preview();}
        }catch{if(id===scan)$("count").textContent="Library unavailable. Try refresh.";}
    }
    $("library").onclick=()=>{
        recent=false;$("search").value="";picker.showModal();$("search").focus();refresh();
    };
    $("exit").onclick=()=>picker.close();
    picker.onclose=()=>{++scan;lazy.disconnect();results.replaceChildren();};
    $("search").oninput=()=>draw();
    $("recent").onclick=()=>{recent=!recent;draw(true);};
    $("refresh").onclick=refresh;
    for(const id of ["list","grid"])$(id).onclick=()=>{grid=id==="grid";draw(true);save();};
    results.onclick=e=>{
        const item=e.target.closest(".item");if(!item)return;
        choose(item.dataset.path);picker.close();
    };

    function updateBox(){
        const [x,y,w,h]=draft;
        const box=$("selection").style;
        box.left=100*x/width+"%";box.top=100*y/height+"%";
        box.width=100*w/width+"%";box.height=100*h/height+"%";
        const maxima=[width-1,height-1,width-x,height-y];
        coords.forEach((id,i)=>{$(id).value=draft[i];$(id).min=i<2?0:1;$(id).max=maxima[i];});
        $("output").textContent=w+" × "+h;
    }
    function reset(){draft=[0,0,width,height];updateBox();}
    $("crop").onclick=()=>{
        if(!width||!height)return;
        draft=validCrop(crop,width,height)?crop.slice():[0,0,width,height];
        editor.showModal();updateBox();
    };
    $("cancel").onclick=()=>editor.close();
    editor.onclose=()=>{start=null;};
    $("reset").onclick=reset;
    $("apply").onclick=()=>{
        if(!validCrop(draft,width,height))return;
        crop=draft[2]===width&&draft[3]===height?null:draft.slice();
        editor.close();status();cropLabel();stage.scrollTop=stage.scrollLeft=0;layout();save();
    };
    coords.forEach((key,index)=>$(key).onchange=()=>{
        const value=Math.round($(key).valueAsNumber);
        if(Number.isFinite(value)){
            draft[index]=Math.min(Number($(key).max),Math.max(Number($(key).min),value));
            draft[2]=Math.min(draft[2],width-draft[0]);draft[3]=Math.min(draft[3],height-draft[1]);
        }
        updateBox();
    });
    function point(e){
        const r=paper.getBoundingClientRect();
        const clamp=n=>Math.min(1,Math.max(0,n));
        return [clamp((e.clientX-r.left)/r.width)*width,clamp((e.clientY-r.top)/r.height)*height];
    }
    paper.onpointerdown=e=>{
        if(e.button!==0||!e.isPrimary)return;
        e.preventDefault();paper.setPointerCapture(e.pointerId);start=point(e);
    };
    paper.onpointermove=e=>{
        if(!start||!e.isPrimary)return;
        draft=rectangle(start,point(e),width,height);updateBox();
    };
    paper.onpointerup=e=>{if(start&&e.isPrimary){paper.onpointermove(e);start=null;}};
    paper.onpointercancel=()=>{start=null;};
    const configure=node.onConfigure,removed=node.onRemoved,added=node.onAdded;
    node.onConfigure=function(...args){
        const ret=configure?.apply(this,args);
        const prefs=node.properties?.mxMini||{};
        grid=prefs.grid!==false;
        const restored=modes.includes(prefs.mode)?prefs.mode:"Fit";
        if(restored!==mode){mode=restored;preview();}
        $("mode").value=mode;power();return ret;
    };
    // Watch native bypass shortcuts too, including changes outside this widget.
    let monitor;
    function used(event){
        const id=event.detail?.node??event.detail;
        if(image&&width&&node.mode===0&&String(id)===String(node.id))remember(image);
    }
    function watch(){
        api.addEventListener?.("executing",used);
        clearInterval(monitor);let last=node.mode;power();
        monitor=setInterval(()=>{if(last!==node.mode){last=node.mode;power();}},400);
    }
    node.onAdded=function(...args){
        const result=added?.apply(this,args);
        if(disposed){disposed=false;resize.observe(stage);preview();}
        watch();return result;
    };
    node.onRemoved=function(...args){
        api.removeEventListener?.("executing",used);
        disposed=true;clearInterval(monitor);++revision;++scan;resize.disconnect();lazy.disconnect();
        if(editor.open)editor.close();if(picker.open)picker.close();
        return removed?.apply(this,args);
    };
    for(const type of ["pointerdown","mousedown","click","dblclick","keydown","keyup","wheel"])
        host.addEventListener(type,e=>e.stopPropagation());
    power();if(node.graph)watch();
    return {widget,minWidth:272,minHeight:230};
}
app.registerExtension({
    name:"Mintxmax.ReferenceMini",
    getCustomWidgets(){return {MINTXMAX_MINI_REFERENCE:mini};},
    nodeCreated(node){
        if(node.comfyClass==="MintxmaxLoadImageMini")node.setSize([310,310]);
    }
});
