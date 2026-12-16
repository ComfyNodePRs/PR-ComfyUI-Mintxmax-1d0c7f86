import { mxPanel } from "./mx/theme.js";
import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const icons = {
    upload: "M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5",
    library: "M3 6h7l2 2h9v12H3z",
    refresh: "M20 10a8 8 0 1 0-1 7M20 4v6h-6",
    list: "M4 5h2m4 0h10M4 12h2m4 0h10M4 19h2m4 0h10",
    grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    image: "M3 4h18v16H3zM3 17l6-6 4 4 3-3 5 5M15 8h1",
};
const icon = key => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key]}"/></svg>`;
const gcd = (a,b) => b ? gcd(b,a%b) : a;
const endpoint = (name,v,large=false) => "/mintxmax/preview?" +
    new URLSearchParams({name,v,large:large?"1":"0"});

function makeBrowser(node, inputName) {
    const host = document.createElement("div");
    host.style.cssText = "position:relative;width:100%;height:100%;min-width:0;pointer-events:auto;";
    const root = host.attachShadow({mode:"open"});
    root.innerHTML = `
    <style>
    section{position:absolute;inset:0;
      background:var(--mx-surface);color:var(--mx-white);border:1px solid var(--mx-line);border-radius:10px;
      padding:10px;display:flex;flex-direction:column;gap:8px;overflow:hidden;
      font:12px/1.4 var(--font);color-scheme:dark}
    button,input{font:inherit;color:inherit;background:var(--mx-header);border:1px solid var(--mx-line);border-radius:6px;min-width:0}
    button{display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;padding:6px 9px;font-weight:550}
    button:hover{background:var(--mx-line)}button:focus-visible,input:focus{outline:1px solid var(--mx-gold);outline-offset:-1px}
    button[aria-pressed=true]{background:var(--mx-line);color:var(--mx-gold);border-color:var(--mx-edge)}
    header,nav,footer{display:flex;align-items:center;gap:8px}
    header small{margin-right:auto;color:var(--mx-gold);font-size:11px;letter-spacing:1.3px;font-weight:700}
    #stage{position:relative;flex:1 1 0;min-height:92px;overflow:hidden;
      background:repeating-conic-gradient(var(--mx-header) 0 25%,var(--mx-surface) 0 50%) 0/18px 18px;
      border:1px dashed var(--mx-line);color:var(--mx-muted);flex-direction:column}
    #stage img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
    section.drag #stage{outline:2px solid var(--mx-gold);outline-offset:-3px}
    #stage svg{color:var(--mx-gold);width:26px;height:26px}
    #stage:has(img:not([hidden])) :is(svg,span){visibility:hidden}
    #filename,.row span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
    #filename{flex:1;font-weight:550}
    #dims{color:var(--mx-muted);font-variant-numeric:tabular-nums;white-space:nowrap;font-size:11px}
    #library{display:flex;flex-direction:column;min-height:115px;height:43%;gap:8px}
    input{padding:7px 9px;flex:1;background:var(--mx-canvas)}
    nav button{padding:7px}
    #results{flex:1;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--mx-line) transparent;
      display:grid;align-content:start;grid-template-columns:minmax(0,1fr);gap:4px;padding:1px 3px 1px 1px}
    #results.grid{grid-template-columns:repeat(auto-fill,minmax(83px,1fr));gap:8px}
    .row{background:var(--mx-header);justify-content:flex-start;padding:4px;gap:8px;font-size:11px;border-color:transparent}
    .row img{width:34px;height:34px;object-fit:contain;background:var(--mx-canvas);border-radius:4px;flex:none}
    .row[aria-pressed=true]{border-color:var(--mx-gold)}
    .grid .row{flex-direction:column;gap:4px}
    .grid .row img{width:100%;height:75px}
    .grid .row span{width:100%}
    #status{color:var(--mx-muted);font-size:11px;overflow-wrap:anywhere}
    #status.error{color:var(--mx-gold)}
    [hidden]{display:none!important}
    </style>
    <section>
      <header><small>Image</small>
        <button id="browse">${icon("library")} Library</button>
        <button id="upload">${icon("upload")} Upload</button>
        <input id="file" type="file" accept=".png,.jpeg,.jpg,.webp" hidden>
      </header>
      <button id="stage" title="Choose an image or drop one here">
        ${icon("image")}<span>Drop an image or click to upload</span><img hidden alt="">
      </button>
      <footer><span id="filename">No image selected</span><span id="dims">PNG · JPEG · WebP</span></footer>
      <div id="library">
        <nav><input id="search" type="search" placeholder="Search images…" aria-label="Search images">
        <button id="refresh" title="Refresh images" aria-label="Refresh">${icon("refresh")}</button>
        <button id="list" title="List view" aria-label="List view">${icon("list")}</button>
        <button id="grid" title="Grid view" aria-label="Grid view">${icon("grid")}</button></nav>
        <div id="results"></div>
      </div>
      <div role="status" id="status" hidden></div>
    </section>`;
    const $ = id => root.getElementById(id);
    const section = root.querySelector("section"), results = $("results"), search = $("search");
    const photo = $("stage").querySelector("img");
    let selected = "", files = [], version = "", serial = 0, listing = 0, ticket = 0;
    let view = "list", open = true, busy = false;
    function message(text="", error=false) {
        $("status").textContent = text;
        $("status").hidden = !text;
        $("status").className = error ? "error" : "";
    }
    function save() {
        node.properties.mintxmaxBrowser = {view, open, search:search.value};
        node.setDirtyCanvas?.(true,true);
        node.graph?.change?.();
    }
    function restore() {
        const state = node.properties?.mintxmaxBrowser || {};
        view = state.view === "grid" ? "grid" : "list";
        open = state.open !== false;
        search.value = state.search || "";
        draw(true);
    }
    async function show(name, v) {
        const id = ++serial;
        version = v;
        $("filename").textContent = name.split("/").pop() || "No image selected";
        $("filename").title = name;
        $("dims").textContent = name ? "Loading…" : "PNG · JPEG · WebP";
        photo.hidden = true;
        if (!name) return;
        try {
            const res = await api.fetchApi(endpoint(name,v,true));
            if (!res.ok) throw Error();
            const [w,h] = res.headers.get("X-Mint-Size").split("x").map(Number);
            const blob = await res.blob();
            if (id !== serial) return;
            const url = URL.createObjectURL(blob);
            try {
                photo.src = url;
                await photo.decode();
            } finally { URL.revokeObjectURL(url); }
            if (id !== serial) return;
            photo.hidden = false;
            const d = gcd(w,h);
            $("dims").textContent = w+" × "+h+"  ·  "+w/d+":"+h/d;
        } catch {
            if (id === serial) $("dims").textContent = "Unavailable · reselect file";
        }
    }
    const observer = new IntersectionObserver(entries => {
        for (const e of entries) if (e.isIntersecting && results.contains(e.target)) {
            e.target.src = e.target.dataset.src;
            observer.unobserve(e.target);
        }
    }, {root:results,rootMargin:"100px"});
    function highlight(reveal=false) {
        for (const row of results.children) {
            const active = row.dataset.path === selected;
            row.setAttribute("aria-pressed",String(active));
            if (active && reveal && open) requestAnimationFrame(()=>{
                if (!row.isConnected) return;
                const y = row.offsetTop - results.offsetTop;
                results.scrollTop = Math.max(0,y-results.clientHeight/2+row.offsetHeight/2);
            });
        }
    }
    function draw(reveal=false) {
        $("library").hidden = !open;
        $("browse").setAttribute("aria-pressed",String(open));
        for (const key of ["grid","list"]) $(key).setAttribute("aria-pressed",String(key===view));
        observer.disconnect();
        results.replaceChildren();
        if (!busy) message();
        if (!open) return;
        results.className = view;
        const filter = search.value.trim().toLowerCase();
        const group = document.createDocumentFragment();
        for (const [path,v] of files) {
            if (!path.toLowerCase().includes(filter)) continue;
            const row = document.createElement("button"), thumb = document.createElement("img");
            row.className = "row";
            row.title = row.dataset.path = path;
            thumb.alt = "";
            thumb.decoding = "async";
            thumb.dataset.src = api.apiURL(endpoint(path,v));
            const label = document.createElement("span");
            label.textContent = view==="list" ? path : path.split("/").pop();
            row.append(thumb,label);
            group.append(row);
            observer.observe(thumb);
        }
        results.append(group);
        if (!busy && !results.childElementCount) message(filter ? "No matching images" : "Upload a PNG, JPEG or WebP to get started.");
        highlight(reveal);
    }
    async function refresh() {
        const id = ++listing;
        try {
            const res = await api.fetchApi("/mintxmax/images",{cache:"no-store"});
            if (!res.ok) throw Error();
            const rows = await res.json();
            if (id !== listing) return;
            files = rows;
            draw(true);
            const v = files.find(r=>r[0]===selected)?.[1] || "missing";
            if (selected && v!==version) show(selected,v);
        } catch { if (id===listing) message("Could not read input folder. Try refresh.",true); }
    }
    mxPanel(root,"browser");
    const widget = node.addDOMWidget(inputName,"MINTXMAX_FILE",host,{
        serialize:true, socketless:true, hideOnZoom:false, getMinHeight:()=>350,
        getValue:()=>selected,
        setValue(value) {
            selected = typeof value==="string" ? value : "";
            show(selected,files.find(r=>r[0]===selected)?.[1] || String(Date.now()));
            highlight(true);
        }
    });
    function select(path) {
        widget.value = path;
        save();
    }
    async function upload(file) {
        if (!file || busy) return;
        if (!/\.(png|jpe?g|webp)$/i.test(file.name)) return message("Choose a PNG, JPEG or WebP file.",true);
        busy = true;
        const id = ++ticket;
        message("Uploading…");
        try {
            const data = new FormData();
            data.append("image",file,file.name);
            data.append("type","input");
            data.append("overwrite","false");
            const res = await api.fetchApi("/upload/image",{method:"POST",body:data});
            if (!res.ok) throw Error();
            const {name,subfolder} = await res.json();
            if (!name) throw Error();
            if (id===ticket) {
                search.value="";
                select(subfolder ? subfolder+"/"+name : name);
            }
            busy=false;
            await refresh();
        } catch { message("Upload failed. Check the file and server connection.",true); }
        finally { busy=false; }
    }
    results.onclick = e => {
        const row=e.target.closest(".row");
        if (row) { ++ticket; select(row.dataset.path); }
    };
    $("stage").onclick = $("upload").onclick = ()=>$("file").click();
    $("file").onchange = e => { upload(e.target.files[0]); e.target.value=""; };
    $("refresh").onclick = refresh;
    $("browse").onclick = () => { open=!open; draw(true); save(); if(open) refresh(); };
    for (const key of ["grid","list"]) $(key).onclick = () => { view=key; draw(true); save(); };
    search.oninput = () => { draw(); results.scrollTop=0; save(); };
    for (const type of ["pointerdown","mousedown","click","dblclick","keydown","keyup","wheel"])
        host.addEventListener(type,e=>e.stopPropagation());
    const drop = e => {
        section.classList.remove("drag");
        const file=e.dataTransfer?.files?.[0];
        if (!file) return false;
        e.preventDefault(); e.stopPropagation();
        upload(file);
        return true;
    };
    host.ondragover = e => { e.preventDefault(); e.stopPropagation(); section.classList.add("drag"); };
    host.ondragleave = () => section.classList.remove("drag");
    host.ondrop = node.onDragDrop = drop;
    node.onDragOver = e => Array.from(e.dataTransfer?.types||[]).includes("Files");
    const configure = node.onConfigure;
    node.onConfigure = function(...args) {
        const result = configure?.apply(this,args);
        restore();
        return result;
    };
    restore();
    refresh();
    return {widget,minWidth:345,minHeight:420};
}

app.registerExtension({
    name:"Mintxmax.ImageLibrary",
    getCustomWidgets() { return {MINTXMAX_FILE:makeBrowser}; },
    nodeCreated(node) {
        if (node.comfyClass === "MintxmaxLoadImage")
            node.setSize([Math.max(380,node.size[0]),Math.max(535,node.size[1])]);
    }
});
