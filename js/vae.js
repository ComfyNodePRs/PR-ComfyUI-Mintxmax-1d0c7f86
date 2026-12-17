import { compactLoader } from "./mx/compactLoader.js";
import { mxPanel } from "./mx/theme.js";
import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const endpoint = "/mintxmax/vaes";
const starKey = "mintxmax.vaes.favourites.v1";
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
    host.style.cssText = "position:relative;width:100%;height:100%;overflow:hidden;pointer-events:auto";
    const root = host.attachShadow({mode:"open"});
    root.innerHTML = `
      <style>
      * {box-sizing:border-box}
      main {position:absolute;inset:0;display:flex;flex-direction:column;gap:8px;padding:12px;
        font:12px/1.42 var(--font);color:var(--mx-white);background:var(--mx-surface);
        color-scheme:dark;overflow:auto;
        scrollbar-color:var(--mx-line) transparent;scrollbar-width:thin}
      header,nav,.row {display:flex;align-items:center;gap:8px}
      header strong {color:var(--mx-gold);font-size:11px;letter-spacing:1.5px;margin-right:auto}
      button,input {font:inherit;cursor:pointer;background:var(--mx-header);border:1px solid var(--mx-line);
        border-radius:6px;color:inherit;padding:7px 9px;min-width:0}
      input {flex:1;cursor:text;background:var(--mx-canvas)}
      button:hover {background:var(--mx-line)}
      button[aria-pressed=true] {background:var(--mx-line);color:var(--mx-gold)}
      small,#count {color:var(--mx-muted);font-size:11px}
      #list {flex:none;max-height:246px;display:flex;flex-direction:column;gap:4px;overflow:auto;
        overscroll-behavior:contain;scrollbar-width:thin;padding-right:3px}
      .row {flex:none;border-radius:8px;border:1px solid transparent;background:var(--mx-header);gap:0}
      .active {background:var(--mx-line);border-color:var(--mx-gold)}
      .pick,.star {border:0;background:transparent;text-align:left}
      .pick {flex:1}
      .pick span,.pick small {display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .star {color:var(--mx-muted);font-size:18px}
      .star[aria-pressed=true] {background:transparent;color:var(--mx-white)}
      .warn {color:var(--mx-gold);font-size:11px;margin-top:5px}
      </style>
      <main class="compact-loader">
        <header><strong>VAE</strong><span id="count"></span><button id="auto" title="Select by model family">Auto</button><button id="refresh">↻ Refresh</button></header>
        <nav><input id="search" type="search" placeholder="Search VAEs…" aria-label="Search VAEs">
        <button id="favs" aria-pressed="false">★ Favourites</button></nav>
        <div id="list"></div>
      </main>`;
    const $ = key => root.getElementById(key);
    let selected="@auto", rows=[], favOnly=false, stars=getStars();
    let target=["",null,"Checking model"], match=null, scan=0;
    const layout=compactLoader(node,root,168);
    mxPanel(root,"vae");
    const widget = node.addDOMWidget(inputName,"MINTXMAX_VAE",host,{
        socketless:true,serialize:true,hideOnZoom:false,getMinHeight:layout.minimum,
        getValue:()=>selected,
        setValue(v) {
            selected=typeof v==="string" && v?v:"@auto";

            draw(true);
        }
    });
    function save(){
        node.properties.mxVAE={query:$("search").value,favOnly};
        node.setDirtyCanvas?.(true,true);
        node.graph?.change?.();
    }
    function draw(reveal=false){
        const list=$("list"), scroll=list.scrollTop;
        const q=$("search").value.trim().toLowerCase();
        const filtered=rows.filter(r=>(!favOnly||stars.has(r.name)) && r.name.toLowerCase().includes(q));
        $("count").textContent=filtered.length+" / "+rows.length;
        $("favs").setAttribute("aria-pressed",String(favOnly));
        $("auto").setAttribute("aria-pressed",String(selected==="@auto"));
        $("auto").title=match||"No unique match. Connect MODEL or select a file.";
        $("count").title=selected!=="@auto" && !rows.some(r=>r.name===selected)?"Missing VAE: "+selected:(selected==="@auto"?match||"":selected);
        list.replaceChildren();
        if(!filtered.length) list.append(make("small",q?"No matching VAEs.":favOnly?"Star a VAE to save it here.":"Place files in models/vae and refresh."));
        for(const file of filtered){
            const active=file.name===(selected==="@auto"?match:selected);
            const row=make("div","",active?"row active":"row");
            const pick=make("button","","pick");
            pick.title=file.name;
            if(target[1] && file.channels && target[1]!==file.channels)
                pick.title+=" · Channel mismatch. Expected "+target[1]+", found "+file.channels+".";
            else if(file.warning)pick.title+=" · "+file.warning;
            pick.setAttribute("aria-current",String(active));
            pick.append(make("span",file.name),make("small",(file.size?formatSize(file.size):"Built-in")+" · "+file.precision+(file.name===match?" · Suggested":"")));
            pick.onclick=()=>{widget.value=file.name;save();};
            const fav=stars.has(file.name);
            const star=make("button",fav?"★":"☆","star");
            star.setAttribute("aria-pressed",String(fav));
            star.title=(fav?"Remove favourite · ":"Favourite · ")+file.name;
            star.setAttribute("aria-label",star.title);
            star.onclick=()=>{
                if(stars.has(file.name)) stars.delete(file.name);else stars.add(file.name);
                try { localStorage.setItem(starKey,JSON.stringify([...stars])); }
                catch { star.title="Browser storage unavailable. Favourites are temporary."; }
                draw();
            };
            row.append(pick,star);list.append(row);
        }
        layout.schedule();
        list.scrollTop=scroll;
        if(reveal)requestAnimationFrame(()=>{
            const current=list.querySelector(".active");
            if(current)list.scrollTop=current.offsetTop-list.offsetTop-list.clientHeight/2+current.offsetHeight/2;
        });
    }
    function context(){
        const valid=n=>["MintxmaxLoadDiffusionModel","UNETLoader"].includes(n?.comfyClass);
        const index=node.inputs?.findIndex(i=>i.name==="model")??-1;
        const upstream=node.graph&&index>=0?node.getInputNode?.(index):null;
        const models=valid(upstream)?[upstream]:(node.graph?._nodes||[]).filter(valid);
        const params=new URLSearchParams();
        for(const m of models.slice(0,2))
            params.append("model",m.widgets?.find(w=>w.name==="unet_name")?.value||"");
        return params.toString();
    }
    async function refresh(){
        const id=++scan;
        try{
            const res=await api.fetchApi(endpoint+"?"+context(),{cache:"no-store"});
            if(!res.ok)throw Error();
            const data=await res.json();
            if(id!==scan)return;
            target=data.target;match=data.match;rows=data.rows;stars=getStars();
            draw(true);
        }catch{
            if(id===scan)$("list").replaceChildren(make("div","Cannot read VAE library. Check server and refresh.","warn"));
        }
    }
    $("auto").onclick=()=>{widget.value="@auto";save();refresh();};
    $("refresh").onclick=refresh;
    $("search").oninput=()=>{draw();$("list").scrollTop=0;save();};
    $("favs").onclick=()=>{favOnly=!favOnly;draw(true);save();};
    const original=node.onConfigure;
    node.onConfigure=function(...args){
        const result=original?.apply(this,args);
        const state=node.properties?.mxVAE||{};
        favOnly=state.favOnly===true;
        $("search").value=state.query||"";
        draw(true);queueMicrotask(refresh);
        return result;
    };
    const connected=node.onConnectionsChange;
    node.onConnectionsChange=function(...args){
        const result=connected?.apply(this,args);
        queueMicrotask(refresh);
        return result;
    };
    for(const event of ["pointerdown","mousedown","click","dblclick","wheel","keyup","keydown"])
        host.addEventListener(event,e=>e.stopPropagation());
    refresh();
    return {widget,minWidth:350,minHeight:168};
}
app.registerExtension({
    name:"Mintxmax.VAE",
    getCustomWidgets(){return {MINTXMAX_VAE:browser};},
    nodeCreated(node){
        if(node.comfyClass==="MintxmaxLoadVAE")
            node.setSize([Math.max(400,node.size[0]),208]);
    }
});
