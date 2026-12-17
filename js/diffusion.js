import { compactLoader } from "./mx/compactLoader.js";
import { mxPanel } from "./mx/theme.js";
import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const base = "/mintxmax/models";
const starKey = "mintxmax.models.favourites.v1";
const size = bytes => {
    const unit = bytes >= 2**30 ? 3 : bytes >= 2**20 ? 2 : 1;
    return (bytes / 1024**unit).toFixed(2)+" "+["B","KiB","MiB","GiB"][unit];
};
function favourites() {
    try { return new Set(JSON.parse(localStorage.getItem(starKey) || "[]")); }
    catch { return new Set(); }
}
function el(tag, text, cls) {
    const node = document.createElement(tag);
    node.textContent = text;
    if (cls) node.className = cls;
    return node;
}

function picker(node, name) {
    const host = document.createElement("div");
    host.style.cssText="position:relative;width:100%;height:100%;overflow:hidden;pointer-events:auto";
    const root=host.attachShadow({mode:"open"});
    root.innerHTML=`
    <style>
    main{position:absolute;inset:0;
      border:1px solid var(--mx-line);border-radius:12px;background:var(--mx-surface);color:var(--mx-white);
      display:flex;flex-direction:column;gap:8px;padding:12px;font:12px/1.4 var(--font);
      color-scheme:dark;overflow:auto;scrollbar-width:thin;scrollbar-color:var(--mx-line) transparent}
    header,nav,.bar,.entry,.pick{display:flex;align-items:center;gap:8px}
    header strong{letter-spacing:1.5px;font-size:11px;color:var(--mx-gold);margin-right:auto}
    #count,small,.hint{font-size:11px;color:var(--mx-muted)}
    button,input{border:1px solid var(--mx-line);background:var(--mx-header);border-radius:6px;padding:7px 9px;
      font:inherit;color:inherit;cursor:pointer;min-width:0}
    input{flex:1;background:var(--mx-canvas);cursor:text}
    nav button{border-color:transparent;background:transparent;flex:1;padding:5px}
    button[aria-pressed=true]{color:var(--mx-gold);background:var(--mx-line)}
    #items{display:flex;flex-direction:column;gap:8px;overflow:auto;max-height:302px;flex:none;
      padding-right:3px;overscroll-behavior:contain;scrollbar-width:thin}
    .entry{flex:none;background:var(--mx-header);border:1px solid transparent;border-radius:8px;gap:0}
    .active{border-color:var(--mx-gold);background:var(--mx-line)}
    .pick{flex:1;text-align:left;padding:5px;background:transparent;border:none;gap:8px}
    .star{font-size:18px;border:none;color:var(--mx-muted);background:transparent}
    .star[aria-pressed=true]{color:var(--mx-white);background:transparent}
    .cover{display:grid;place-items:center;background:linear-gradient(145deg,var(--mx-line),var(--mx-surface));
      width:44px;height:44px;flex:none;border-radius:6px;overflow:hidden;color:var(--mx-gold);font-weight:650;letter-spacing:1px}
    .cover img{width:44px;height:44px;object-fit:cover}
    .title{min-width:0;flex:1}
    .title span{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    .title small{display:block;margin-top:2px}
    #downloads{border-top:1px solid var(--mx-line);padding-top:9px;overflow-wrap:anywhere;flex:none}
    .warn{color:var(--mx-gold);font-size:11px;margin-top:4px}
    #downloads{display:grid;gap:8px}
    #start{background:var(--mx-gold);color:var(--mx-header);font-weight:600}
    progress{width:100%;accent-color:var(--mx-gold)}
    [hidden]{display:none!important}
    </style>
    <main class="compact-loader">
      <header><strong>Models</strong><span id="count"></span><button id="hf" title="Experimental public model downloads">↓ Hugging Face</button></header>
      <div id="downloads" hidden>
        <small>Experimental · Public .safetensors only. Verify the publisher and license first. Saves to models/diffusion_models.</small>
        <input id="url" placeholder="https://huggingface.co/…/resolve/main/…" aria-label="Public model URL" autocomplete="off">
        <input id="key" type="password" placeholder="Local Mintxmax key · never enter an HF token" aria-label="Local download key" autocomplete="off">
        <div class="bar"><button id="start">Download</button><button id="check">Status</button><button id="cancel">Cancel</button></div>
        <progress id="progress" hidden></progress><small id="notice" role="status"></small>
      </div>
      <div class="bar"><input type="search" id="query" aria-label="Search diffusion models" placeholder="Search models…"><button id="refresh" title="Rescan folders">↻ Refresh</button></div>
      <nav><button id="all">All</button><button id="stars">★ Favourites</button><button id="recent">Recent</button></nav>
      <div id="items"></div>
    </main>`;
    const $=id=>root.getElementById(id);
    const tabs=["all","stars","recent"];
    let value="", rows=[], recent=[], tab="all", requestID=0, timer, first=true;
    let stars=favourites();
    const save=()=>{
        node.properties.mxDiffusion={tab,query:$("query").value};
        node.setDirtyCanvas?.(true,true);
        node.graph?.change?.();
    };
    const layout=compactLoader(node,root,220);
    mxPanel(root,"diffusion");
    const widget=node.addDOMWidget(name,"MINTXMAX_DIFFUSION_FILE",host,{
        serialize:true,socketless:true,hideOnZoom:false,getMinHeight:layout.minimum,
        getValue:()=>value,
        setValue(v){
            value=typeof v==="string"?v:"";
            if(value) first=false;
            draw(true);
        }
    });

    function draw(reveal=false){
        const q=$("query").value.trim().toLowerCase();
        const visible=rows.filter(r=>r.name.toLowerCase().includes(q) &&
          (tab==="all" || (tab==="stars"?stars.has(r.name):recent.includes(r.name))));
        if(tab==="recent") visible.sort((a,b)=>recent.indexOf(a.name)-recent.indexOf(b.name));
        for(const key of tabs) $(key).setAttribute("aria-pressed",String(tab===key));
        $("count").textContent=visible.length+" / "+rows.length;
        $("count").title=value && !rows.some(r=>r.name===value)?"Missing model: "+value:value;
        const list=$("items"), scroll=list.scrollTop;
        list.replaceChildren();
        if(!visible.length) list.append(el("small",q?"No matches.":tab==="stars"?"Star a model to keep it here.":tab==="recent"?"Successfully loaded models appear here for this server session.":"No models found. Add weights to models/diffusion_models, then refresh."));
        for(const row of visible){
            const active=row.name===value, starred=stars.has(row.name);
            const item=el("div","",active?"entry active":"entry");
            const pick=el("button","","pick");
            pick.title=row.name;
            pick.setAttribute("aria-current",String(active));
            const short=row.name.split(/[\\/]/).pop();
            const initials=short.slice(0,2).toUpperCase();
            const cover=el("div",initials,"cover");
            if(row.cover){
                const img=document.createElement("img");
                img.alt="";img.loading="lazy";img.decoding="async";
                img.onerror=()=>cover.textContent=initials;
                img.src=api.apiURL(base+"/cover?"+new URLSearchParams({name:row.name,v:row.cover}));
                cover.replaceChildren(img);
            }
            const title=el("div","","title");
            title.append(el("span",row.name),el("small",size(row.size)+"  ·  "+short.split(".").pop().toUpperCase()));
            pick.append(cover,title);
            pick.onclick=()=>{widget.value=row.name;save();};
            const star=el("button",starred?"★":"☆","star");
            star.title=(starred?"Remove favourite · ":"Favourite · ")+row.name;
            star.setAttribute("aria-label",star.title);
            star.setAttribute("aria-pressed",String(starred));
            star.onclick=()=>{
                stars=favourites();
                if(stars.has(row.name)) stars.delete(row.name);else stars.add(row.name);
                try { localStorage.setItem(starKey,JSON.stringify([...stars])); }
                catch { star.title="Browser storage unavailable. Favourites are temporary."; }
                draw();
            };
            item.append(pick,star);list.append(item);
        }
        layout.schedule();
        list.scrollTop=scroll;
        if(reveal) requestAnimationFrame(()=>{
            const active=list.querySelector(".active");
            if(active) list.scrollTop=active.offsetTop-list.offsetTop-list.clientHeight/2+active.offsetHeight/2;
        });
    }

    async function refresh(){
        const id=++requestID;
        try{
            const res=await api.fetchApi(base,{cache:"no-store"});
            if(!res.ok)throw Error();
            const data=await res.json();
            if(id!==requestID)return;
            rows=data.models;recent=data.recent;stars=favourites();
            if(first && !value && rows.some(r=>r.name===data.preferred))widget.value=data.preferred;
            else draw(true);
            first=false;
        }catch{if(id===requestID)$("items").replaceChildren(el("span","Could not read models. Check the server and refresh.","warn"));}
    }
    for(const key of tabs)$(key).onclick=()=>{
        tab=key;stars=favourites();draw(true);save();
        if(key==="recent")refresh();
    };
    $("refresh").onclick=refresh;
    $("query").oninput=()=>{draw();$("items").scrollTop=0;save();};
    const old=node.onConfigure;
    node.onConfigure=function(...args){
        const result=old?.apply(this,args);
        const state=node.properties?.mxDiffusion||{};
        tab=tabs.includes(state.tab)?state.tab:"all";
        $("query").value=state.query||"";
        draw(true);
        return result;
    };
    $("hf").onclick=()=>{
        $("downloads").hidden=!$("downloads").hidden;
        layout.schedule();
        $("hf").setAttribute("aria-pressed",String(!$("downloads").hidden));
    };
    async function transfer(payload){
        clearTimeout(timer);
        const key=$("key").value.trim();
        if(!key||key.startsWith("hf_")){ $("notice").textContent="Enter the local Mintxmax key, never a Hugging Face token.";return; }
        const opts={headers:{"X-Mintxmax-Key":key},cache:"no-store"};
        if(payload){opts.method="POST";opts.headers["Content-Type"]="application/json";opts.body=JSON.stringify(payload);}
        try{
            const res=await api.fetchApi("/mintxmax/hf",opts);
            if(!res.ok){$("notice").textContent=(await res.text()).slice(0,160);return;}
            const job=await res.json();
            $("notice").textContent=job.error||[job.state,job.name,job.total?size(job.done)+" / "+size(job.total):""].filter(Boolean).join(" · ");
            const running=["checking","downloading"].includes(job.state);
            $("progress").hidden=!running;
            if(job.total){$("progress").max=job.total;$("progress").value=job.done;}
            else $("progress").removeAttribute("value");
            if(running && node.graph)timer=setTimeout(()=>transfer(),1700);
            else if(job.state==="complete")refresh();
        }catch{$("notice").textContent="Connection interrupted. Check status before retrying.";}
    }
    $("start").onclick=()=>transfer({url:$("url").value});
    $("check").onclick=()=>transfer();
    $("cancel").onclick=()=>transfer({cancel:true});
    const removed=node.onRemoved;
    node.onRemoved=function(...args){clearTimeout(timer);$("key").value="";return removed?.apply(this,args);};
    for(const type of ["pointerdown","mousedown","click","dblclick","keydown","keyup","wheel"])
        host.addEventListener(type,e=>e.stopPropagation());
    refresh();
    return {widget,minWidth:360,minHeight:220};
}
app.registerExtension({
    name:"Mintxmax.DiffusionBrowser",
    getCustomWidgets(){return {MINTXMAX_DIFFUSION_FILE:picker};},
    nodeCreated(node){
        if(node.comfyClass==="MintxmaxLoadDiffusionModel")
            node.setSize([Math.max(node.size[0],410),275]);
    }
});
