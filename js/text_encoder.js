import { mxPanel } from "./mx/theme.js";
import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const endpoint = "/mintxmax/encoders";
const starKey = "mintxmax.textEncoders.favourites.v1";
const formatSize = n => n >= 2**30 ? (n/2**30).toFixed(2)+" GiB" : (n/2**20).toFixed(1)+" MiB";
function make(tag, text, cls) {
    const result = document.createElement(tag);
    result.textContent = text;
    if (cls) result.className = cls;
    return result;
}
function getStars() {
    try { return new Set(JSON.parse(localStorage.getItem(starKey) || "[]")); }
    catch { return new Set(); }
}

function browser(node, inputName) {
    const host = document.createElement("div");
    host.style.cssText = "position:relative;width:100%;height:100%;pointer-events:auto";
    const root = host.attachShadow({mode:"open"});
    root.innerHTML = `
      <style>
      * {box-sizing:border-box}
      main {position:absolute;inset:0;display:flex;flex-direction:column;gap:8px;padding:12px;
        font:12px/1.42 var(--font);color:var(--mx-white);background:var(--mx-surface);
        color-scheme:dark;overflow:auto;
        scrollbar-color:var(--mx-line) transparent;scrollbar-width:thin}
      header,nav,.row,.tags,.route {display:flex;align-items:center;gap:8px}
      header strong {color:var(--mx-gold);font-size:11px;letter-spacing:1.5px;margin-right:auto}
      button,input {font:inherit;cursor:pointer;background:var(--mx-header);border:1px solid var(--mx-line);
        border-radius:6px;color:inherit;padding:7px 9px;min-width:0}
      input {flex:1;cursor:text;background:var(--mx-canvas)}
      button:hover {background:var(--mx-line)}
        button[aria-pressed=true],.tag {background:var(--mx-line);color:var(--mx-gold)}
      small,#count {color:var(--mx-muted);font-size:11px}
      #list {flex:1 0 108px;display:flex;flex-direction:column;gap:4px;overflow:auto;
        overscroll-behavior:contain;scrollbar-width:thin;padding-right:3px}
      .row {border-radius:8px;border:1px solid transparent;background:var(--mx-header);gap:0}
      .active {background:var(--mx-line);border-color:var(--mx-gold)}
      .pick,.star {border:0;background:transparent;text-align:left}
      .pick {flex:1}
      .pick span,.pick small {display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .star {color:var(--mx-muted);font-size:18px}
      .star[aria-pressed=true] {background:transparent;color:var(--mx-white)}
      #info {border-top:1px solid var(--mx-line);padding-top:9px;max-height:200px;overflow:auto;
        flex:none;overflow-wrap:anywhere;scrollbar-width:thin}
      .tags {flex-wrap:wrap;margin:6px 0}
      .tag {padding:3px 6px;font-size:11px;border-radius:5px}
      .route {margin-top:6px;flex-wrap:wrap}
      .route strong {color:var(--mx-gold)}
      .warn {color:var(--mx-gold);font-size:11px;margin-top:5px}
      </style>
      <main>
        <header><strong>Encoders</strong><span id="count"></span><button id="refresh">↻ Refresh</button></header>
        <nav><input id="search" type="search" placeholder="Search text encoders…" aria-label="Search text encoders">
        <button id="favs" aria-pressed="false">★ Favourites</button></nav>
        <div id="list"></div>
        <div id="info" aria-live="polite"></div>
      </main>`;
    const $ = key => root.getElementById(key);
    let selected="", rows=[], favOnly=false, stars=getStars(), first=true;
    let metadata=null, status="", request=0, scan=0;
    mxPanel(root,"text_encoder");
    const widget = node.addDOMWidget(inputName,"MINTXMAX_ENCODER",host,{
        socketless:true,serialize:true,hideOnZoom:false,getMinHeight:()=>345,
        getValue:()=>selected,
        setValue(v) {
            selected=typeof v==="string"?v:"";
            if(selected) first=false;
            draw(true);
            inspect();
        }
    });
    function save(){
        node.properties.mxEncoder={query:$("search").value,favOnly};
        node.setDirtyCanvas?.(true,true);
        node.graph?.change?.();
    }
    function draw(reveal=false){
        const list=$("list"), scroll=list.scrollTop;
        const q=$("search").value.trim().toLowerCase();
        const filtered=rows.filter(r=>(!favOnly||stars.has(r.name)) && r.name.toLowerCase().includes(q));
        $("count").textContent=filtered.length+" / "+rows.length;
        $("favs").setAttribute("aria-pressed",String(favOnly));
        list.replaceChildren();
        if(!filtered.length) list.append(make("small",q?"No matching encoders.":favOnly?"Star an encoder to save it here.":"Place files in models/text_encoders and refresh."));
        for(const file of filtered){
            const active=file.name===selected;
            const row=make("div","",active?"row active":"row");
            const pick=make("button","","pick");
            pick.title=file.name;
            pick.setAttribute("aria-current",String(active));
            pick.append(make("span",file.name),make("small",formatSize(file.size)+" · "+file.name.split(".").pop().toUpperCase()));
            pick.onclick=()=>{widget.value=file.name;save();};
            const fav=stars.has(file.name);
            const star=make("button",fav?"★":"☆","star");
            star.setAttribute("aria-pressed",String(fav));
            star.title=(fav?"Remove favourite · ":"Favourite · ")+file.name;
            star.setAttribute("aria-label",star.title);
            star.onclick=()=>{
                if(stars.has(file.name)) stars.delete(file.name);else stars.add(file.name);
                try { localStorage.setItem(starKey,JSON.stringify([...stars])); }
                catch { $("info").append(make("div","Browser storage disabled. Favourites are temporary.","warn")); }
                draw();
            };
            row.append(pick,star);list.append(row);
        }
        list.scrollTop=scroll;
        if(reveal)requestAnimationFrame(()=>{
            const current=list.querySelector(".active");
            if(current)list.scrollTop=current.offsetTop-list.offsetTop-list.clientHeight/2+current.offsetHeight/2;
        });
    }
    function show(){
        const panel=$("info");
        panel.replaceChildren(make("strong",selected||"Select a text encoder"));
        if(!metadata){
            if(status)panel.append(make("div",status,"warn"));
            return;
        }
        const tags=make("div","","tags");
        for(const t of [metadata.architecture,metadata.precision,formatSize(metadata.size)])tags.append(make("span",t,"tag"));
        panel.append(tags,make("small",metadata.source+" · dominant stored precision"));
        const chosen=node.widgets?.find(w=>w.name==="type")?.value||"auto";
        const recipe=chosen==="auto"?metadata.auto:chosen;
        const route=make("div","","route");
        route.append(make("small",chosen==="auto"?"Auto →":"Manual →"),make("strong",recipe||"Choose type below"));
        panel.append(route);
        const warnings=[...metadata.warnings];
        if(chosen!=="auto" && metadata.profiles.length && !metadata.profiles.includes(chosen))
            warnings.unshift("Unusual pairing. Expected type: "+metadata.profiles.join(", ")+".");
        const models=(node.graph?._nodes||[]).filter(n=>["MintxmaxLoadDiffusionModel","UNETLoader"].includes(n.comfyClass));
        const file=models.length===1?models[0].widgets?.find(w=>w.name==="unet_name")?.value:"";
        if(/qwenimage21/.test(String(file||"").toLowerCase().replace(/[^a-z0-9]/g,"")) &&
            (metadata.code!=="QWEN3VL_8B" || recipe!=="qwen_image"))
            warnings.unshift("Qwen Image 2.1 detected by model name. Use Qwen3-VL 8B with qwen_image for that pipeline.");
        for(const warning of warnings)panel.append(make("div",warning,"warn"));
        panel.scrollTop=0;
    }
    async function inspect(){
        const ticket=++request;
        metadata=null;
        status=selected?"Inspecting encoder…":"";
        show();
        if(!selected)return;
        try{
            const response=await api.fetchApi(endpoint+"/info?"+new URLSearchParams({name:selected}),{cache:"no-store"});
            if(!response.ok)throw Error();
            const data=await response.json();
            if(ticket!==request)return;
            metadata=data;status="";
        }catch{
            if(ticket!==request)return;
            status="Encoder unavailable. Refresh or select an installed file.";
        }
        show();
    }
    async function refresh(){
        const ticket=++scan;
        try {
            const response=await api.fetchApi(endpoint,{cache:"no-store"});
            if(!response.ok)throw Error();
            const data=await response.json();
            if(ticket!==scan)return;
            rows=data.rows;stars=getStars();
            if(first && !selected && rows.some(r=>r.name===data.preferred))widget.value=data.preferred;
            else {draw(true);inspect();}
            first=false;
        }catch{
            if(ticket===scan)$("list").replaceChildren(make("div","Could not list encoders. Check the server and refresh.","warn"));
        }
    }
    $("refresh").onclick=refresh;
    $("search").oninput=()=>{draw();$("list").scrollTop=0;save();};
    $("favs").onclick=()=>{favOnly=!favOnly;draw(true);save();};
    const original=node.onConfigure;
    node.onConfigure=function(...args){
        const result=original?.apply(this,args);
        const state=node.properties?.mxEncoder||{};
        favOnly=state.favOnly===true;
        $("search").value=state.query||"";
        draw(true);show();
        return result;
    };
    const changed=node.onWidgetChanged;
    node.onWidgetChanged=function(key,...args){
        const result=changed?.call(this,key,...args);
        if(key==="type")queueMicrotask(show);
        return result;
    };
    for(const event of ["pointerdown","mousedown","click","dblclick","wheel","keyup","keydown"])
        host.addEventListener(event,e=>e.stopPropagation());
    refresh();
    return {widget,minWidth:350,minHeight:400};
}
app.registerExtension({
    name:"Mintxmax.TextEncoder",
    getCustomWidgets(){return {MINTXMAX_ENCODER:browser};},
    nodeCreated(node){
        if(node.comfyClass==="MintxmaxLoadTextEncoder")
            node.setSize([Math.max(400,node.size[0]),Math.max(515,node.size[1])]);
    }
});
