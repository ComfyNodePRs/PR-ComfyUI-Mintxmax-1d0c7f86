import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const route="/mintxmax/loras";
const initial=()=>({version:1,rows:[],cache:"last",insert:true,position:"after",separator:"comma"});
const qwen=[{"name":"Qwen21-NSW%20Qwen%20by%20TheseAlpacas%20V2.safetensors","model":0.4,"clip":0.4,"enabled":true,"base":[0.4,0.4],"linked":true,"auto":true,"trigger":true,"words":""},{"name":"lenovo_qwen21.safetensors","model":0.6,"clip":0.6,"enabled":true,"base":[0.6,0.6],"linked":true,"auto":true,"trigger":true,"words":""}];
const storage="mintxmax.loras.v1.";
function read(key,fallback){
    try{return JSON.parse(localStorage.getItem(storage+key))??fallback;}catch{return fallback;}
}
function label(name){
    try{name=decodeURIComponent(name);}catch{}
    return name.split(/[\\/]/).pop().replace(/\.(safetensors|pt|ckpt|bin|pth)$/i,"");
}
function family(name){
    const key=String(name||"").toLowerCase().replace(/[^a-z0-9]/g,"");
    return [["qwenimage21","Qwen Image 2.1"],["qwen21","Qwen Image 2.1"],["qwenimage","Qwen Image"],
        ["flux2","FLUX.2"],["flux1","FLUX.1"],["sdxl","SDXL"],["sd15","SD 1.x"],["wan21","Wan 2.1"],["wan22","Wan 2.2"]]
        .find(([k])=>key.includes(k))?.[1]||"";
}
function tag(type,text="",cls=""){
    const x=document.createElement(type);x.className=cls;x.textContent=text;return x;
}
function button(text,title,action,cls=""){
    const x=tag("button",text,cls);x.title=title;x.setAttribute("aria-label",title);x.onclick=action;return x;
}
function pressed(el,on){el.setAttribute("aria-pressed",String(on));return el;}
function field(text,value,options,change){
    const line=tag("label",text,"setting"),select=tag("select");
    for(const [key,title] of options)select.append(new Option(title,key));
    select.value=value;select.onchange=()=>change(select.value);line.append(select);return line;
}
function manager(node,name){
    const host=tag("div");
    host.style.cssText="position:relative;width:100%;height:100%;pointer-events:auto";
    const root=host.attachShadow({mode:"open"});
    root.innerHTML=`
    <style>
    *{box-sizing:border-box;scrollbar-width:thin;scrollbar-color:#46574f transparent}
    main{--mint:#99edca;--line:#35413b;--muted:#abbaaf;--gold:#f6c88d;
      position:absolute;inset:0;display:flex;flex-direction:column;gap:10px;padding:13px;
      font:12px/1.45 Inter,system-ui,sans-serif;color:#f0f6f2;color-scheme:dark;background:#151a18;
      border:1px solid var(--line);border-radius:13px;overflow:auto}
    button,input,select,textarea{font:inherit;color:inherit;background:#242d28;min-width:0;
      border:1px solid var(--line);border-radius:7px;padding:6px 9px;accent-color:var(--mint)}
    button,select{cursor:pointer} button:hover,select:hover{background:#333f39}
    button:disabled{opacity:.35;cursor:default}
    button:focus-visible,input:focus,select:focus,textarea:focus{outline:1px solid var(--mint);outline-offset:-1px}
    button[aria-pressed=true]{background:#263e34;color:var(--mint);border-color:#537962}
    button.primary{background:var(--mint);color:#12271e;font-weight:650;border:0}
    input,textarea{background:#101511}input[type=search],input[type=text],.grow{flex:1;min-width:0}
    header,nav,.bar,.line,.setting,.slider,.title{display:flex;align-items:center;gap:6px}
    header strong{color:var(--mint);font-size:10px;letter-spacing:1.6px;margin-right:auto}
    small,.muted,#count{color:var(--muted);font-size:11px}
    nav{padding:3px;background:#101412;border-radius:9px;gap:2px}
    nav button{background:transparent;border:1px solid transparent;flex:1;padding:6px 2px}
    #body{min-height:205px;flex:1;display:flex;flex-direction:column;gap:9px}
    .scroll{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:1px 4px 2px 1px}
    .scroll>*+*{margin-top:7px}
    .card{padding:10px;border-radius:10px;background:#202723;border:1px solid var(--line)}
    .card.off{background:#191e1b}.off .slider,.off .title .grow{opacity:.55}
    .card.over{border-top:3px solid var(--mint)}.title{margin-bottom:6px}
    .ellipsis{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;min-width:0}
    .title b{display:block;font-size:12px;font-weight:600}
    .icon{background:transparent;border:1px solid transparent;padding:3px 5px;line-height:18px}
    .handle{font-size:18px;color:var(--muted);cursor:grab;user-select:none;padding:4px}
    .switch{width:31px;height:18px;border-radius:12px;padding:2px;background:#424b46;flex:none}
    .switch:after{content:"";display:block;width:12px;height:12px;border-radius:50%;background:#c3cac6}
    .switch[aria-pressed=true]:after{margin-left:13px;background:var(--mint)}
    .slider{margin-top:3px;font-variant-numeric:tabular-nums}
    .slider small{width:42px}
    input[type=range]{padding:0;flex:1;min-width:35px;cursor:pointer;height:15px}
    input[type=number]{width:65px;padding:3px 5px;font-size:11px}
    .footer{border-top:1px solid var(--line);padding-top:7px;font-size:11px;overflow-wrap:anywhere}
    #triggers{color:var(--mint);max-height:46px;overflow:auto;user-select:text}
    .tile{display:flex;align-items:center;gap:6px;border-radius:9px;background:#202723;border:1px solid transparent;padding:5px}
    .tile.added{border-color:#558c74}.star[aria-pressed=true]{color:#ffd788;background:transparent;border-color:transparent}
    .grid{display:grid;align-content:start;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:7px}
    .grid .tile{display:grid;grid-template-columns:minmax(0,1fr) auto;margin:0}
    .grid .cover,.grid .grow{grid-column:1/-1}.grid .grow{width:100%}
    .cover{width:46px;height:46px;flex:none;display:grid;place-items:center;overflow:hidden;border-radius:6px;
      background:linear-gradient(145deg,#334e45,#17241f);color:var(--mint);font-weight:650;letter-spacing:1px}
    .grid .cover{width:100%;height:102px}.cover img{width:100%;height:100%;object-fit:cover;min-height:0}
    .tile b,.tile small{display:block}.tile b{font-weight:550}
    details{margin-top:6px}summary{cursor:pointer;color:var(--muted);font-size:11px}
    textarea{width:100%;resize:vertical;margin-top:6px;min-height:50px}
    .setting{justify-content:space-between;padding:7px 0;flex-wrap:wrap}
    .setting select{max-width:65%}.warning,#message{color:var(--gold);font-size:11px;overflow-wrap:anywhere}
    .empty{padding:20px 10px;text-align:center;color:var(--muted)}.empty button{margin-top:12px}
    .wrap{flex-wrap:wrap}.bar small{margin-right:auto}.mini{font-size:11px;padding:4px 7px}
    [hidden]{display:none!important}
    </style>
    <main>
      <header><strong>MINTXMAX</strong><span id="count"></span><button class="primary" id="add">＋ Add LoRA</button></header>
      <nav><button id="stack">Stack</button><button id="library">Library</button><button id="presets">Presets</button><button id="settings">Settings</button></nav>
      <div id="body"></div><div id="message" role="status" hidden></div>
      <div class="footer"><small>TRIGGERS</small><div id="triggers"></div></div>
    </main>`;
    const $=id=>root.getElementById(id),body=$("body");
    let state=initial(),tab="stack",files=[],ready=false,query="",filter="all",grid=true;
    let stars=new Set(read("stars",[])),presets=read("presets",[]),allowLookup=false;
    let drag=null,viewScroll=0,refreshID=0;
    const info=new Map(),pending=new Set();
    const widget=node.addDOMWidget(name,"MINTXMAX_LORAS",host,{
        socketless:true,serialize:true,hideOnZoom:false,getMinHeight:()=>420,
        getValue:()=>JSON.stringify(state),
        setValue(value){
            if(!value)return;
            const next=typeof value==="string"?JSON.parse(value):structuredClone(value);
            if(next.version!==1||!Array.isArray(next.rows))throw Error("Unsupported Mintxmax LoRA stack");
            state=next;render();
        }
    });
    function notice(msg=""){$("message").textContent=msg;$("message").hidden=!msg;}
    function persist(key,value){
        try{localStorage.setItem(storage+key,JSON.stringify(value));return true;}
        catch{notice("Browser storage unavailable. Save the workflow to retain the current stack.");return false;}
    }
    function active(row){return row.enabled && (row.model!==0 || (row.clip!==0 && node.inputs?.some(i=>i.name==="clip"&&i.link!=null)));}
    function detected(row){return info.get(row.name)||{};}
    function words(row){
        const list=[...(row.auto?detected(row).words||[]:[]),...(row.words||"").split(/[,\n]/)];
        return list.map(w=>w.trim()).filter(Boolean);
    }
    function footer(){
        const enabled=state.rows.filter(active);
        $("count").textContent=enabled.length+" / "+state.rows.length+" active";
        const results=[],seen=new Set();
        for(const row of enabled)if(row.trigger)for(const w of words(row)){
            const k=w.toLowerCase();if(!seen.has(k)){seen.add(k);results.push(w);}
        }
        $("triggers").textContent=results.join({comma:", ",space:" ",line:" · "}[state.separator])||"No active words";
    }
    function save(redraw=false){
        node.properties.mxLoRAView={grid};
        node.setDirtyCanvas?.(true,true);node.graph?.change?.();
        if(redraw)render();else footer();
    }
    function modelFamily(){
        if (!node.graph) return "";
        const i=node.inputs?.findIndex(p=>p.name==="model")??-1;
        let upstream=i>=0?node.getInputNode?.(i):null;
        for(let n=0;n<12&&upstream;n++){
            const file=upstream.widgets?.find(w=>w.name==="unet_name")?.value;
            if(file)return family(file);
            const k=upstream.inputs?.findIndex(p=>p.name==="model")??-1;
            upstream=k>=0?upstream.getInputNode?.(k):null;
        }
        return "";
    }
    function warning(row){
        const data=detected(row),current=modelFamily(),hint=data.family||row.remoteFamily||family(row.name);
        if(data.missing)return "Missing file · disable or replace this LoRA.";
        if(data.warning)return data.warning;
        if(hint&&current&&!hint.startsWith(current)&&!current.startsWith(hint+" Klein"))return "Check compatibility · "+hint+" vs "+current;
        return "";
    }
    function updateLabels(){
        footer();
        for(const card of body.querySelectorAll?.(".card[data-idx]")||[]){
            const row=state.rows[Number(card.dataset.idx)];if(!row)continue;
            card.querySelector(".warning").textContent=warning(row);
            card.querySelector(".detected").textContent=detected(row).words?.join(", ")||"No local words found";
            card.querySelector(".family").textContent=hintFor(row);
        }
    }
    function hintFor(row){
        const data=detected(row);
        return (data.family||row.remoteFamily||family(row.name)||"Unknown family")+" · "+(data.source||"Estimate");
    }
    async function inspect(row){
        if(info.has(row.name)||pending.has(row.name))return;
        pending.add(row.name);
        try{
            const res=await api.fetchApi(route+"/info?"+new URLSearchParams({name:row.name}),{cache:"no-store"});
            info.set(row.name,res.ok?await res.json():{missing:res.status===404,warning:"Metadata unavailable."});
        }catch{info.set(row.name,{warning:"Metadata unavailable."});}
        finally{pending.delete(row.name);updateLabels();}
    }
    function cover(file){
        const c=tag("div",label(file.name).slice(0,2).toUpperCase(),"cover");
        if(file.cover){
            const img=tag("img");img.alt="";img.loading="lazy";img.decoding="async";img.draggable=false;
            img.onerror=()=>c.textContent=label(file.name).slice(0,2).toUpperCase();
            img.src=api.apiURL(route+"/cover?"+new URLSearchParams({name:file.name,v:file.cover}));
            c.replaceChildren(img);
        }
        return c;
    }
    function find(name){return files.find(f=>f.name===name)||files.find(f=>f.name.replaceAll("%20"," ")===name.replaceAll("%20"," "));}
    function go(next){tab=next;viewScroll=0;notice();render();}
    function render(){
        for(const key of ["stack","library","presets","settings"])pressed($(key),key===tab);
        body.replaceChildren();footer();
        for(const row of state.rows)inspect(row);
        ({stack,library,presets:presetPage,settings})[tab]();
        const list=body.querySelector(".scroll");
        if(list){list.scrollTop=viewScroll;list.onscroll=()=>viewScroll=list.scrollTop;}
    }
    function applyPreset(preset){
        if(state.rows.length&&!confirm("Replace the current stack? Save it as a preset first if you want to keep it."))return;
        state=structuredClone(preset);
        for(const row of state.rows)row.name=find(row.name)?.name||row.name;
        save();go("stack");
    }
    function move(from,to){
        if(from===to||from<0||from>=state.rows.length||to<0||to>=state.rows.length)return;
        state.rows.splice(to,0,state.rows.splice(from,1)[0]);save(true);
    }
    function stack(){
        const bar=tag("div","","bar"),list=tag("div","","scroll");
        bar.append(tag("small",modelFamily()||"Model family unknown"));
        for(const on of [true,false])bar.append(button(on?"Enable all":"Disable all",on?"Enable all":"Disable all",()=>{
            for(const row of state.rows)row.enabled=on;save(true);
        },"mini"));
        body.append(bar,list);
        if(!state.rows.length){
            const empty=tag("div","Add adapters from your library or start with your Qwen pair.","empty");
            empty.append(tag("br"),button("Load Qwen 2.1 pair","TheseAlpacas 0.40 + Lenovo 0.60",()=>applyPreset({...initial(),rows:qwen})));
            list.append(empty);
        }
        state.rows.forEach((row,index)=>{
            const card=tag("div","",row.enabled?"card":"card off");card.dataset.idx=index;
            const top=tag("div","","title"),handle=tag("span","⠿","handle");
            handle.title="Drag to reorder";handle.draggable=true;
            handle.ondragstart=e=>{drag=index;e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",String(index));e.stopPropagation();};
            handle.ondragend=()=>{drag=null;for(const c of list.children)c.classList.remove("over");};
            card.ondragover=e=>{if(drag===null)return;e.preventDefault();e.stopPropagation();card.classList.add("over");};
            card.ondragleave=()=>card.classList.remove("over");
            card.ondrop=e=>{if(drag===null)return;e.preventDefault();e.stopPropagation();card.classList.remove("over");move(drag,index);drag=null;};
            const title=tag("div","","grow");title.title=row.name;
            title.append(tag("b",label(row.name),"ellipsis"),tag("small",hintFor(row),"family"));
            const on=pressed(button("","Enable "+row.name,()=>{row.enabled=!row.enabled;save(true);},"switch"),row.enabled);
            const up=button("↑","Move up",()=>move(index,index-1),"icon"),down=button("↓","Move down",()=>move(index,index+1),"icon");
            up.disabled=!index;down.disabled=index===state.rows.length-1;
            top.append(handle,on,cover(find(row.name)||row),title,up,down,button("×","Remove "+row.name,()=>{state.rows.splice(index,1);save(true);},"icon"));
            card.append(top,tag("div",warning(row),"warning"));
            const controls={};
            function sync(){
                for(const key of ["model","clip"]){
                    const [range,num]=controls[key];
                    range.value=row[key];num.value=row[key].toFixed(2);
                }
                footer();
            }
            for(const [i,key] of ["model","clip"].entries()){
                const line=tag("div","","slider"),range=tag("input"),num=tag("input");
                range.type="range";range.min=-2;range.max=2;range.step=.01;
                num.type="number";num.min=-100;num.max=100;num.step=.01;
                for(const input of [range,num])input.setAttribute("aria-label",label(row.name)+" "+key+" strength");
                controls[key]=[range,num];
                function set(v){
                    if(Number.isFinite(v)){
                        row[key]=Math.max(-100,Math.min(100,v));
                        if(row.linked)row[key==="model"?"clip":"model"]=row[key];
                    }
                    sync();
                }
                range.oninput=()=>set(range.valueAsNumber);
                range.onchange=()=>save();
                num.onchange=()=>{set(num.valueAsNumber);save();};
                line.append(tag("small",i?"CLIP":"Model"),range,num,button("↺","Reset "+key+" strength",()=>{set(row.base?.[i]??1);save();},"icon"));
                card.append(line);
            }
            sync();
            const details=tag("details"),summary=tag("summary","Trigger words"),input=tag("textarea");
            input.placeholder="Custom words, separated by commas";input.value=row.words;input.maxLength=16384;
            input.oninput=()=>{row.words=input.value;save();};
            function toggle(key,title){
                const b=button(title,title,()=>{
                    row[key]=!row[key];pressed(b,row[key]);
                    if(key==="linked"&&row.linked){row.clip=row.model;sync();}
                    save();
                },"mini");
                return pressed(b,row[key]);
            }
            const tools=tag("div","","bar wrap");tools.style.marginTop="6px";
            tools.append(toggle("linked","Link strengths"),toggle("trigger","Triggers"),toggle("auto","Local words"));
            details.append(summary,tag("small",detected(row).words?.join(", ")||"No local words found","detected"),input);
            if(allowLookup)details.append(button("Look up on Civitai","Fetch public trained words by SHA-256",()=>lookup(row,input),"mini"));
            card.append(tools,details);list.append(card);
        });
    }
    function library(){
        const bar=tag("div","","bar"),search=tag("input"),list=tag("div","","scroll");
        search.type="search";search.placeholder="Search LoRAs or folders…";search.value=query;
        const filters=tag("select");
        for(const [key,title] of [["all","All"],["stars","★ Favourites"],["used","In stack"],["match","Family match"]])
            filters.append(new Option(title,key));
        filters.value=filter;filters.title="Filter library";
        bar.append(search,filters,button(grid?"☷":"▦",grid?"List view":"Grid view",()=>{grid=!grid;save();render();}),
            button("↻","Refresh library",refresh));
        const count=tag("small");body.append(bar,count,list);
        function draw(){
            const term=query.toLowerCase().trim(),current=modelFamily();
            const shown=files.filter(f=>{
                if(!(f.name+" "+label(f.name)).toLowerCase().includes(term))return false;
                if(filter==="stars")return stars.has(f.name);
                if(filter==="used")return state.rows.some(r=>find(r.name)?.name===f.name);
                if(filter==="match")return current && (info.get(f.name)?.family||f.family)===current;
                return true;
            });
            count.textContent=ready?shown.length+" / "+files.length+" files · "+(filter==="match"?"Filename and inspected metadata":"Choose + to add"):"Reading library…";
            list.replaceChildren();list.className=grid?"scroll grid":"scroll";
            if(!shown.length&&ready)list.append(tag("small","No matches. Check models/loras and refresh."));
            for(const file of shown){
                const added=state.rows.some(r=>r.name===file.name||r.name.replaceAll("%20"," ")===file.name.replaceAll("%20"," "));
                const tile=tag("div","",added?"tile added":"tile");tile.title=file.name;
                const title=tag("div","","grow");
                title.append(tag("b",label(file.name),"ellipsis"),tag("small",(file.size/1048576).toFixed(1)+" MiB · "+(info.get(file.name)?.family||file.family||"Unknown"),"ellipsis"));
                const star=pressed(button(stars.has(file.name)?"★":"☆","Favourite "+file.name,()=>{
                    if(stars.has(file.name))stars.delete(file.name);else stars.add(file.name);
                    persist("stars",[...stars]);draw();
                },"star icon"),stars.has(file.name));
                const add=button(added?"✓ Added":"+ Add",added?"Show stack":"Add "+file.name,()=>{
                    if(added){go("stack");return;}
                    if(state.rows.length>=64){notice("Stack limit is 64 LoRAs.");return;}
                    const row={name:file.name,model:1,clip:1,enabled:true,base:[1,1],linked:false,trigger:true,auto:true,words:""};
                    state.rows.push(row);inspect(row);save();draw();
                },"mini");
                tile.append(cover(file),title,add,star);list.append(tile);
            }
        }
        search.oninput=()=>{query=search.value;list.scrollTop=0;draw();};
        filters.onchange=()=>{filter=filters.value;list.scrollTop=0;draw();};
        draw();
    }
    function presetPage(){
        const bar=tag("div","","bar"),input=tag("input"),list=tag("div","","scroll");
        input.type="text";input.placeholder="Name this combination";input.maxLength=64;
        bar.append(input,button("Save preset","Save current stack in this browser",()=>{
            const title=input.value.trim();
            if(!title||!state.rows.length){notice("Add LoRAs and enter a preset name.");return;}
            const entry={title,state:structuredClone(state)};
            for(const row of entry.state.rows)row.base=[row.model,row.clip];
            const old=presets.findIndex(p=>p.title===title);
            if(old>=0&&!confirm("Replace this saved preset?"))return;
            const next=presets.slice();if(old>=0)next[old]=entry;else next.push(entry);
            if(persist("presets",next)){presets=next;notice("Preset saved.");render();}
        },"primary"));
        body.append(bar,tag("small","Presets and favourites are local to this browser. The active stack travels with your workflow."),list);
        function entry(title,preset,index){
            const card=tag("div","","card"),line=tag("div","","line");
            line.append(tag("b",title,"grow ellipsis"),button("Load","Load "+title,()=>applyPreset(preset),"mini"));
            if(index>=0)line.append(button("Delete","Delete "+title,()=>{
                if(!confirm("Remove this saved preset?"))return;
                const next=presets.filter((_,i)=>i!==index);
                if(persist("presets",next)){presets=next;render();}
            },"mini"));
            card.append(line);
            for(const row of preset.rows)card.append(tag("div",label(row.name)+" · "+row.model.toFixed(2)+(row.enabled?"":" · off"),"muted ellipsis"));
            list.append(card);
        }
        entry("Qwen 2.1 · TheseAlpacas + Lenovo",{...initial(),rows:qwen},-1);
        presets.forEach((p,i)=>entry(p.title,p.state,i));
    }
    function settings(){
        const list=tag("div","","scroll");body.append(list);
        const change=key=>v=>{state[key]=v;save();};
        list.append(field("Weight cache",state.cache,[["none","Off"],["last","Last file"],["all","Active stack"]],change("cache")),
            tag("small","Active stack keeps all selected weights in system RAM. Choose Off for large stacks."),
            field("Insert triggers",state.insert?"yes":"no",[["yes","On"],["no","Off"]],v=>{state.insert=v==="yes";save();}),
            field("Position",state.position,[["after","After prompt"],["before","Before prompt"]],change("position")),
            field("Separator",state.separator,[["comma","Comma"],["line","New line"],["space","Space"]],change("separator")),
            tag("div","Connect prompt input and send the prompt output to your text encoder. MODEL-only links cannot change a prompt.","card"),
            field("Civitai lookup",allowLookup?"yes":"no",[["no","Off"],["yes","Allow manual lookup"]],v=>{allowLookup=v==="yes";}),
            tag("small","Off by default. Each lookup asks before sharing the file hash with Civitai. No API key or account required for public results."),
            tag("div","Local words use embedded metadata and adjacent .civitai.info, .json or .txt files. Disable Local words for custom text only. Unlink strengths to reset just one slider.","card"));
    }
    async function lookup(row,input){
        if(!allowLookup||!confirm("Send the SHA-256 hash of "+row.name+" to Civitai to look up public trigger words?"))return;
        notice("Checking file hash and public metadata…");
        try{
            const res=await api.fetchApi(route+"/civitai?"+new URLSearchParams({name:row.name}),{
                method:"POST",headers:{"X-Mintxmax-Lookup":"confirm"}});
            if(!res.ok)throw Error();
            const result=await res.json();
            if(!state.rows.includes(row))return;
            if(result.family)row.remoteFamily=result.family;
            if(result.words.length){
                row.words=[...new Set([...row.words.split(/[,\n]/),...result.words].map(w=>w.trim()).filter(Boolean))].join(", ").slice(0,16384);
                input.value=row.words;notice("Imported trigger words. Review before running.");
            }else notice("No public trigger words found.");
            save();updateLabels();
        }catch{notice("Public lookup unavailable. Add words manually or use a local sidecar.");}
    }
    async function refresh(){
        const id=++refreshID;
        try{
            const response=await api.fetchApi(route,{cache:"no-store"});
            if(!response.ok)throw Error();
            const data=await response.json();if(id!==refreshID)return;
            files=data;ready=true;info.clear();notice();render();
        }catch{notice("Cannot list LoRAs. Check server and refresh.");}
    }
    for(const key of ["stack","library","presets","settings"])$(key).onclick=()=>go(key);
    $("add").onclick=()=>go("library");
    const original=node.onConfigure;
    node.onConfigure=function(...args){
        const result=original?.apply(this,args);
        grid=node.properties?.mxLoRAView?.grid!==false;
        render();return result;
    };
    const connected=node.onConnectionsChange;
    node.onConnectionsChange=function(...args){
        const result=connected?.apply(this,args);queueMicrotask(updateLabels);return result;
    };
    for(const type of ["pointerdown","mousedown","click","dblclick","keydown","keyup","wheel","dragstart","dragover","drop"])
        host.addEventListener(type,e=>e.stopPropagation());
    render();refresh();
    return {widget,minWidth:390,minHeight:480};
}
app.registerExtension({
    name:"Mintxmax.LoRAManager",
    getCustomWidgets(){return {MINTXMAX_LORAS:manager};},
    nodeCreated(node){
        if(node.comfyClass==="MintxmaxLoRAManager")
            node.setSize([Math.max(450,node.size[0]),Math.max(670,node.size[1])]);
    }
});
