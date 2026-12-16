import { mxPanel } from "./mx/theme.js";
import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const route = "/mintxmax/loras";
const defaults = () => ({
    version: 1, rows: [], cache: "last", separator: "comma",
    split: false, strength: 1, step: 0.05, thumbnails: true
});
function decode(name) {
    try { return decodeURIComponent(name); } catch { return name; }
}
function title(name) {
    return decode(name.split(/[\\/]/).pop()).replace(/\.(safetensors|pt|pth|ckpt|bin)$/i,"");
}
function element(tag, text="", cls="") {
    const e=document.createElement(tag);
    e.textContent=text;
    e.className=cls;
    return e;
}
function button(text, label, action, cls="") {
    const b=element("button",text,cls);
    b.type="button";
    b.title=label;
    b.setAttribute("aria-label",label);
    b.onclick=action;
    return b;
}
function toggle(label, value, action) {
    const b=button("",label,()=>action(!value),"switch");
    b.setAttribute("role","switch");
    b.setAttribute("aria-checked",String(value));
    return b;
}
function number(label, value, step, action, min=-100, max=100) {
    const input=element("input");
    input.type="number";
    input.title=label;
    input.setAttribute("aria-label",label);
    input.min=min; input.max=max; input.step=step; input.value=value;
    input.onchange=()=>{
        if (Number.isFinite(input.valueAsNumber)) {
            value=Math.min(max,Math.max(min,input.valueAsNumber));
            action(value);
        }
        input.value=value;
    };
    input.onkeydown=e=>{if(e.key==="Enter")input.blur();};
    return input;
}
function field(label, input) {
    const line=element("label",label,"field");
    line.append(input);
    return line;
}
function select(value, choices, change) {
    const s=element("select");
    for (const [k,v] of choices) s.append(new Option(v,k));
    s.value=value;
    s.onchange=()=>change(s.value);
    return s;
}

function manager(node, name) {
    const host=element("div");
    host.style.cssText="width:100%;height:100%;pointer-events:auto;position:relative";
    const root=host.attachShadow({mode:"open"});
    const style=element("style",`
    main,dialog{font:12px/1.4 var(--font);color-scheme:dark;color:var(--mx-white);
      background:var(--mx-surface);border:1px solid var(--mx-line);border-radius:10px;padding:7px;}
    main{position:absolute;inset:0;overflow:auto;overscroll-behavior:contain}
    header,.row,.field,.file{display:flex;align-items:center;gap:8px}
    header{justify-content:center;padding:2px 0 6px}
    .row{padding:4px 0;border-top:1px solid var(--mx-line)}
    button,input,select,textarea{font:inherit;color:inherit;background:var(--mx-header);
      border:1px solid var(--mx-line);border-radius:6px;padding:5px 7px;min-width:0;accent-color:var(--mx-gold)}
    button,select,input[type=checkbox]{cursor:pointer}
    button:hover{background:var(--mx-line)}button:disabled{opacity:.4;cursor:default}
    .add{color:var(--mx-gold);font-weight:600}.icon{background:transparent;border-color:transparent}
    .switch{width:30px;height:18px;border-radius:12px;padding:2px;background:var(--mx-line);flex:none}
    .switch:after{display:block;content:"";background:var(--mx-muted);width:12px;height:12px;border-radius:50%}
    .switch[aria-checked=true]{background:var(--mx-line)}
    .switch[aria-checked=true]:after{background:var(--mx-gold);margin-left:12px}
    .name,.grow{flex:1;text-align:left;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;min-width:0}
    .off>*:not(.switch){opacity:.5}.missing{color:var(--mx-error);border-color:var(--mx-muted)}
    input[type=number]{width:65px;flex:none;padding:5px;background:var(--mx-canvas)}
    dialog{margin:auto;width:min(400px,90vw);max-height:78vh;padding:14px;overflow:auto;overscroll-behavior:contain}
    dialog::backdrop{background:rgb(18 18 18 / 46%)}dialog header strong{flex:1;overflow-wrap:anywhere}
    dialog>button,.file,input[type=search],textarea{width:100%;margin-top:5px;text-align:left}
    .file{background:var(--mx-header);border-color:transparent}.file img{width:34px;height:34px;object-fit:cover;border-radius:4px}
    .field{justify-content:space-between;margin:7px 0;overflow-wrap:anywhere}
    .files{max-height:48vh;overflow:auto}.muted{color:var(--mx-muted);font-size:11px;overflow-wrap:anywhere;padding:5px 0}
    .preview{max-width:100%;max-height:150px;display:block;margin:6px auto}textarea{resize:vertical;min-height:55px}
    `);
    const main=element("main"), dialog=element("dialog");
    root.append(style,main,dialog);
    let state=defaults(), files=null, lookup=false, request=0;
    const countHeight=()=>Math.min(416,64+state.rows.length*44);
    mxPanel(root,"lora");
    const widget=node.addDOMWidget(name,"MINTXMAX_LORAS",host,{
        serialize:true, socketless:true, hideOnZoom:false, getMinHeight:countHeight,
        getValue:()=>JSON.stringify(state),
        setValue(value) {
            if(!value)return;
            const saved=typeof value==="string"?JSON.parse(value):value;
            if(saved.version!==1||!Array.isArray(saved.rows))throw Error("Unsupported Mintxmax LoRA stack");
            state={...defaults(),...saved,rows:saved.rows.map(r=>({...r}))};
            state.split=saved.split??state.rows.some(r=>r.model!==r.clip||r.linked===false);
            for(const key of ["insert","position"])delete state[key];
            draw();
        }
    });
    function save(redraw=true) {
        if(redraw)draw();
        node.setDirtyCanvas?.(true,true);
        node.graph?.change?.();
    }
    function fit() {
        if(!node.graph||!node.setSize)return;
        const w=Math.max(node.size[0],state.split?410:335);
        node.setSize([w,Math.max(node.size[1],countHeight()+108)]);
    }
    function close(){if(dialog.open)dialog.close();}
    function open(label) {
        dialog.replaceChildren();
        const bar=element("header");
        bar.append(element("strong",label),button("×","Close",close,"icon"));
        dialog.append(bar);
        if(!dialog.open)dialog.showModal();
    }
    function fileFor(name) {
        return files?.find(f=>f.name===name)||files?.find(f=>decode(f.name)===decode(name));
    }
    function image(file,cls="") {
        const img=element("img","",cls);
        img.alt="";img.loading="lazy";
        img.src=api.apiURL(route+"/cover?"+new URLSearchParams({name:file.name,v:file.cover}));
        img.onerror=()=>img.remove();
        return img;
    }
    async function refresh() {
        const id=++request;
        try {
            const res=await api.fetchApi(route,{cache:"no-store"});
            if(!res.ok)throw Error();
            const result=await res.json();
            if(id===request){files=result;draw();}
        }catch{if(id===request){files=null;draw();}}
    }
    function pick(row=null) {
        open(row?"Change LoRA":"Add LoRA");
        const search=element("input"), list=element("div","","files");
        search.type="search";search.placeholder="Search by name or folder";
        function show() {
            const q=search.value.trim().toLowerCase();
            list.replaceChildren();
            if(files===null){list.append(element("div","Reading library…","muted"));return;}
            let last=null;
            for(const f of files){
                if(!decode(f.name).toLowerCase().includes(q)&&!f.name.toLowerCase().includes(q))continue;
                const parts=f.name.split(/[\\/]/);parts.pop();
                const folder=parts.join("/")||"LoRAs";
                if(folder!==last)list.append(element("div",folder,"muted"));
                last=folder;
                const item=button("",f.name,()=>{
                    const fresh={name:f.name,model:state.strength,clip:state.strength,enabled:true,
                        trigger:true,auto:true,words:"",excluded:[]};
                    if(!row)state.rows.push(fresh);
                    else if(title(row.name)===title(f.name))row.name=f.name;
                    else Object.assign(row,fresh,{model:row.model,clip:row.clip,enabled:row.enabled});
                    close();save();fit();
                },"file");
                if(state.thumbnails&&f.cover)item.append(image(f));
                item.append(element("span",title(f.name),"grow"));
                list.append(item);
            }
            if(!list.children.length)list.append(element("div",q?"No matches":"Add files to models/loras.","muted"));
        }
        search.oninput=show;
        dialog.append(search,list);show();search.focus();
        refresh().then(()=>{
            if(!dialog.contains(list))return;
            if(files===null)list.replaceChildren(element("div","Could not read the library. Reopen to retry.","muted"));
            else show();
        });
    }
    function actions(row) {
        const i=state.rows.indexOf(row);
        open(title(row.name));
        const act=(text,fn,disabled=false)=>{
            const b=button(text,text,()=>{fn();close();save();fit();});
            b.disabled=disabled;dialog.append(b);
        };
        act("Move up",()=>state.rows.splice(i-1,0,...state.rows.splice(i,1)),i===0);
        act("Move down",()=>state.rows.splice(i+1,0,...state.rows.splice(i,1)),i===state.rows.length-1);
        act("Duplicate",()=>state.rows.splice(i+1,0,JSON.parse(JSON.stringify(row))),state.rows.length>=64);
        act("Remove",()=>state.rows.splice(i,1));
    }
    async function details(row) {
        open(title(row.name));
        const file=fileFor(row.name);
        if(state.thumbnails&&file?.cover)dialog.append(image(file,"preview"));
        const words=element("div","Reading local words…","muted"),custom=element("textarea");
        custom.placeholder="Custom trigger words, separated by commas";
        custom.maxLength=16384;custom.value=row.words||"";
        custom.oninput=()=>{row.words=custom.value;save(false);};
        const enabled=element("input");enabled.type="checkbox";enabled.checked=row.trigger!==false;
        enabled.onchange=()=>{row.trigger=enabled.checked;save(false);};
        dialog.append(field("Output trigger words",enabled),words,custom);
        if(lookup)dialog.append(button("Look up on Civitai","Look up public trigger words",async()=>{
            if(!confirm("Send this LoRA’s SHA-256 hash to Civitai for public trigger words?"))return;
            try{
                const response=await api.fetchApi(route+"/civitai?"+new URLSearchParams({name:row.name}),
                    {method:"POST",headers:{"X-Mintxmax-Lookup":"confirm"}});
                if(!response.ok)throw Error();
                const data=await response.json();
                if(!dialog.contains(custom))return;
                custom.value=[custom.value,...data.words].filter(Boolean).join(", ").slice(0,16384);
                custom.oninput();
                if(!data.words.length)dialog.append(element("small","No public words found."));
            }catch{if(dialog.contains(custom))dialog.append(element("small","Lookup unavailable."));}
        }));
        try{
            const response=await api.fetchApi(route+"/info?"+new URLSearchParams({name:row.name}),{cache:"no-store"});
            if(!response.ok)throw Error();
            const data=await response.json();
            words.textContent=data.warning||(data.words.length?"":"No embedded trigger words.");
            const excluded=new Set(row.auto===false?data.words:row.excluded||[]);
            for(const word of data.words){
                const box=element("input");box.type="checkbox";box.checked=!excluded.has(word);
                box.onchange=()=>{
                    if(box.checked)excluded.delete(word);else excluded.add(word);
                    row.auto=true;row.excluded=[...excluded];save(false);
                };
                words.append(field(word,box));
            }
        }catch{words.textContent="Local metadata unavailable.";}
    }
    function settings() {
        open("LoRA settings");
        function option(text,current,fn){
            const box=element("input");box.type="checkbox";box.checked=current;
            box.onchange=()=>{fn(box.checked);save();fit();};
            dialog.append(field(text,box));
        }
        option("Separate MODEL and CLIP strengths",state.split,v=>{
            state.split=v;
            if(!v)for(const row of state.rows)row.clip=row.model;
        });
        option("Show thumbnails",state.thumbnails,v=>state.thumbnails=v);
        option("Show manual Civitai lookup",lookup,v=>lookup=v);
        dialog.append(
            field("Starting strength",number("Starting strength",state.strength,0.05,v=>{state.strength=v;save(false);})),
            field("Step",number("Step",state.step,0.01,v=>{state.step=v;save();},0.01,1)),
            field("Trigger separator",select(state.separator,[["comma","Comma"],["line","New line"],["space","Space"]],v=>{state.separator=v;save(false);})),
            field("Weight cache",select(state.cache,[["none","Off"],["last","Last file"],["all","Active stack"]],v=>{state.cache=v;save(false);})));
    }
    function draw() {
        const scroll=main.scrollTop;
        const bar=element("header"),all=state.rows.length>0&&state.rows.every(r=>r.enabled);
        const add=button("＋ Add LoRA","Add LoRA",()=>pick(),"add");
        add.disabled=state.rows.length>=64;
        const master=toggle("Toggle all LoRAs",all,v=>{for(const r of state.rows)r.enabled=v;save();});
        master.disabled=!state.rows.length;
        bar.append(add,element("small","All"),master,button("⚙","LoRA settings",settings,"icon"));
        main.replaceChildren(bar);
        for(const row of state.rows) {
            const line=element("div","",row.enabled?"row":"row off");
            const missing=files!==null&&!fileFor(row.name);
            const pickName=button((missing?"Missing · ":"")+title(row.name),row.name,()=>pick(row),missing?"name missing":"name");
            line.append(pickName,number(state.split?"MODEL":"Strength",row.model,state.step,v=>{
                row.model=v;if(!state.split)row.clip=v;save(false);
            }));
            if(state.split)line.append(number("CLIP",row.clip,state.step,v=>{row.clip=v;save(false);}));
            line.append(button("ⓘ","Trigger words and info",()=>details(row),"icon"),
                toggle("Enable "+row.name,row.enabled,v=>{row.enabled=v;save();}));
            line.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();actions(row);};
            main.append(line);
        }
        if(files!==null&&state.rows.some(r=>r.enabled&&!fileFor(r.name)))
            main.append(element("div","Missing files are skipped. Click a filename to replace it.","muted"));
        main.scrollTop=scroll;
    }
    const configure=node.onConfigure;
    node.onConfigure=function(...args){
        const result=configure?.apply(this,args);
        // Old workflows may still carry the two unused prompt sockets.
        if(this.inputs?.[2]?.name==="prompt" && this.inputs[2].link==null)this.removeInput?.(2);
        if(this.outputs?.[3]?.name==="prompt" && !this.outputs[3].links?.length)this.removeOutput?.(3);
        if(this.size?.[1]>=650 && state.rows.length<=6)
            this.setSize?.([state.split?410:350,Math.max(170,countHeight()+108)]);
        draw();return result;
    };
    const removed=node.onRemoved;
    node.onRemoved=function(...args){close();return removed?.apply(this,args);};
    for(const event of ["pointerdown","mousedown","click","dblclick","keydown","keyup","wheel","contextmenu"])
        host.addEventListener(event,e=>e.stopPropagation());
    draw();refresh();
    return {widget,minWidth:320,minHeight:155};
}

app.registerExtension({
    name:"Mintxmax.LoRAManager",
    getCustomWidgets(){return {MINTXMAX_LORAS:manager};},
    nodeCreated(node){
        if(node.comfyClass==="MintxmaxLoRAManager")node.setSize([350,170]);
    }
});
