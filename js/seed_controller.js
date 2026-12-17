import { mxPanel, palette } from "./mx/theme.js";
import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const TYPE="MintxmaxSeedController";
const LIMIT=1n<<64n;
const MODES=["random","fixed","increment","decrement"];
const random64=()=>{
    const [high,low]=crypto.getRandomValues(new Uint32Array(2));
    return (BigInt(high)<<32n)|BigInt(low);
};
function roll(digits,old){
    const min=digits===1?0n:10n**BigInt(digits-1);
    const range=10n**BigInt(digits)-min;
    let n;
    do { n=random64(); } while(n>=LIMIT-LIMIT%range || String(min+n%range)===old);
    return String(min+n%range);
}
function exact(value){
    const text=String(value).trim();
    if(typeof value==="number"&&!Number.isSafeInteger(value))throw Error("Use a decimal string for large seeds.");
    if(!/^[0-9]{1,20}$/.test(text)||BigInt(text)>=LIMIT)throw Error("Enter 0 to 18446744073709551615.");
    return String(BigInt(text));
}
function nextSeed(s){
    if(s.locked||s.mode==="fixed")return s.seed;
    if(s.mode==="random")return roll(s.digits,s.seed);
    return String((BigInt(s.seed)+(s.mode==="increment"?1n:LIMIT-1n))%LIMIT);
}
function parse(raw){
    const data=typeof raw==="string"?JSON.parse(raw):raw;
    return {
        seed:exact(data.seed),mode:MODES.includes(data.mode)?data.mode:"fixed",
        locked:!!data.locked,compact:data.compact!==false,
        digits:Math.min(19,Math.max(1,Math.trunc(Number(data.digits)||16))),
        secondary:exact(data.secondary??"0"),
        strength:Math.max(0,Math.min(1,Number(data.strength)||0)),
        id:/^[a-f0-9]{12,40}$/.test(data.id)?data.id:random64().toString(16).padStart(16,"0")
    };
}
const link=(v)=>Array.isArray(v)&&v.length===2&&Number.isInteger(v[1])?String(v[0]):null;

// Follow an explicit image -> VAE decode -> sampler -> seed path. Never use
// the current text field or the most recent preview from another queue item.
function receipt(job,nodeId,owner){
    const graph=job?.prompt?.[2];
    const entry=graph?.[nodeId];
    if(entry?.class_type!==TYPE||job.status?.completed===false)return null;
    let snapshot;
    try{snapshot=parse(entry.inputs.settings);}catch{return null;}
    if(snapshot.id!==owner)return null;
    const samplers=Object.entries(graph).filter(([,n])=>
        ["KSampler","KSamplerAdvanced","MintxmaxAdvancedSampler"].includes(n.class_type)&&
        link(n.inputs.seed??n.inputs.noise_seed)===String(nodeId));
    const groups=new Map();
    for(const [outId,output] of Object.entries(job.outputs||{})){
        const input=graph[outId]?.inputs;
        let decoderId=link(input?.images??input?.image);
        if(["MintxmaxProductIdentityRestore","MintxmaxAutoLabelRestore"].includes(graph[decoderId]?.class_type))
            decoderId=link(graph[decoderId].inputs.photo);
        const decode=graph[decoderId];
        if(!["VAEDecode","VAEDecodeTiled"].includes(decode?.class_type))continue;
        const samplerId=link(decode.inputs.samples);
        if(!samplers.some(([id])=>id===samplerId))continue;
        const frames=output?.images??output?.mintxmax_frames;
        if(!Array.isArray(frames))continue;
        // SaveImage and PreviewImage often receive the same decoded batch.
        // Match by decoder and batch index before considering a preview fallback.
        const size=frames.length;
        frames.slice(0,36).forEach((file,index)=>{
            if(!file?.filename||!["temp","output"].includes(file.type))return;
            const key=decoderId+":"+index;
            if(!groups.has(key))groups.set(key,{index,size,files:[]});
            groups.get(key).files.push(file);
        });
    }
    const images=Array.from(groups.values()).slice(0,36);
    for(const group of images)
        group.files.sort((a,b)=>Number(b.type==="output")-Number(a.type==="output"));
    return {snapshot,images,file:images[0]?.files[0]};
}
async function thumbnail(file){
    const query=new URLSearchParams({filename:file.filename,subfolder:file.subfolder||"",type:file.type});
    const res=await api.fetchApi("/view?"+query,{cache:"no-store"});
    if(!res.ok)throw Error("Image unavailable");
    const bitmap=await createImageBitmap(await res.blob());
    try{
        const canvas=document.createElement("canvas");
        const scale=Math.min(1,224/Math.max(bitmap.width,bitmap.height));
        canvas.width=Math.max(1,Math.round(bitmap.width*scale));
        canvas.height=Math.max(1,Math.round(bitmap.height*scale));
        const ctx=canvas.getContext("2d");
        ctx.fillStyle=palette.canvas;ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
        return canvas.toDataURL("image/jpeg",0.8);
    }finally{bitmap.close();}
}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const pending=new Map();
function jobResult(id){
    if(!pending.has(id)){
        const read=(async()=>{
            for(const delay of [150,400,900,1800]){
                await sleep(delay);
                const res=await api.fetchApi("/history/"+encodeURIComponent(id),{cache:"no-store"});
                if(res.ok){
                    const data=await res.json();
                    if(data[id])return data[id];
                }
            }
            throw Error("No completed history record.");
        })().finally(()=>pending.delete(id));
        pending.set(id,read);
    }
    return pending.get(id);
}
function el(tag,text="",cls=""){
    const e=document.createElement(tag);e.textContent=text;e.className=cls;return e;
}
function button(text,title,fn){
    const b=el("button",text);b.type="button";b.title=title;b.onclick=fn;return b;
}
function controller(node,name){
    const host=el("div");
    host.style.cssText="position:relative;width:100%;height:100%;pointer-events:auto";
    const root=host.attachShadow({mode:"open"});
    root.innerHTML=`
    <style>
    main,dialog{color:var(--mx-white);background:var(--mx-surface);color-scheme:dark;
      border:1px solid var(--mx-line);border-radius:10px;font:12px/1.4 var(--font);padding:8px}
    main{position:absolute;inset:0;overflow:auto}
    .line,header,footer,.actions{display:flex;gap:8px;align-items:center}
    .actions{margin-top:6px;flex-wrap:wrap}
    button,input,select{background:var(--mx-header);color:inherit;border:1px solid var(--mx-line);border-radius:6px;
      cursor:pointer;font:inherit;font-size:12px;min-width:0;padding:5px 7px}
    input{cursor:text;background:var(--mx-canvas);accent-color:var(--mx-gold)}
    button:hover{background:var(--mx-line)}button:disabled{opacity:.46;cursor:default}
    #seed,#secondary{flex:1;font:13px ui-monospace,monospace;color:var(--mx-gold);min-width:0}
    #mode{max-width:110px}
    .accent,button[aria-pressed=true]{color:var(--mx-gold);border-color:var(--mx-edge);background:var(--mx-line)}
    .push{margin-right:auto}
    #note,small{font-size:11px;color:var(--mx-muted)}
    #note{margin-top:5px;overflow-wrap:anywhere}
    #recent{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:8px}
    .recentItem{position:relative;padding:3px;overflow:hidden;border-radius:6px;text-align:center}
    .recentItem:hover{border-color:var(--mx-gold)}
    .recentItem img{display:block;object-fit:contain;width:100%;height:74px;background:var(--mx-canvas);border-radius:4px}
    .recentItem span{display:block;margin-top:4px;font:11px/1.3 ui-monospace,monospace;overflow-wrap:anywhere;color:var(--mx-gold)}
    .recentItem small{position:absolute;right:5px;top:5px;padding:1px 4px;border-radius:4px;background:rgb(18 18 18 / 86%);color:var(--mx-white)}
    #note.error{color:var(--mx-gold)}
    #advanced{margin-top:8px;padding-top:8px;border-top:1px solid var(--mx-line)}
    #advanced .line{margin-bottom:6px}
    #digits{width:52px}#amount{flex:1;cursor:pointer;padding:0}
    dialog{margin:auto;width:min(790px,94vw);max-height:87vh;padding:14px;overflow:auto;overscroll-behavior:contain}
    dialog header,dialog footer{flex-wrap:wrap;gap:8px}
    #cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(148px,1fr));gap:8px;margin:12px 0}
    .card{display:flex;flex-direction:column;gap:8px;border-radius:9px;background:var(--mx-header);min-width:0;
      border:1px solid var(--mx-line);padding:7px;overflow-wrap:anywhere}
    .card.checked{border-color:var(--mx-gold)}
    .picture{width:100%;aspect-ratio:1;object-fit:contain;background:var(--mx-canvas);display:grid;
      place-items:center;border-radius:5px;color:var(--mx-muted);cursor:pointer;padding:0}
    .card strong{font:12px ui-monospace,monospace;color:var(--mx-gold)}
    .card input{cursor:pointer}
    #cards.compare{grid-template-columns:repeat(2,minmax(0,1fr))}
    #cards.compare.many{grid-template-columns:repeat(3,minmax(0,1fr))}
    dialog::backdrop{background:rgb(18 18 18 / 79%)}
    [hidden]{display:none!important}
    </style>
    <main>
      <div class="line">
        <input id="seed" type="text" inputmode="numeric" aria-label="Seed" spellcheck="false">
        <select id="mode" aria-label="Seed mode">
          <option value="random">Random</option><option value="fixed">Fixed</option>
          <option value="increment">Increment</option><option value="decrement">Decrement</option>
        </select>
        <button id="lock" title="Freeze the displayed seed">Lock</button>
        <button id="new" class="accent" title="Generate a new fixed seed">New</button>
      </div>
      <div class="actions">
        <button id="copy">Copy</button><button id="previous" title="Restore the last different completed seed">Previous</button>
        <button id="history" class="accent">History</button><span class="push"></span>
        <button id="options">Settings</button>
      </div>
      <div id="recent" aria-label="Recent results. Click an image to restore its seed." hidden></div>
      <div id="advanced" hidden>
        <div class="line"><label for="digits">Random digits</label><input id="digits" type="number" min="1" max="19" step="1"></div>
        <div class="line"><label for="secondary">Secondary</label><input id="secondary" inputmode="numeric" aria-label="Secondary seed"><button id="roll2">New</button></div>
        <div class="line"><label for="amount">Variation</label><input id="amount" type="range" min="0" max="1" step="0.01"><output id="percent"></output></div>
        <small>Experimental · Route MODEL and seed to the same sampler. Zero keeps the original noise.</small>
      </div>
      <div id="note" role="status" hidden></div>
    </main>
    <dialog id="modal">
      <header><strong class="push">Seed history</strong><label><input type="checkbox" id="photos" checked> Save thumbnails</label><button id="compare">Compare</button><button id="close">Done</button></header>
      <div id="cards"></div>
      <footer><small id="summary" class="push"></small><button id="clear">Clear history</button></footer>
    </dialog>`;
    const $=id=>root.getElementById(id);
    const modal=$("modal"),cards=$("cards");
    let state=parse({seed:"8718499852",mode:"random",digits:16,compact:true});
    let entries=[],compare=false,sequence=0,storageId="",removed=false;
    const selected=new Set();
    const extraHeight=()=>entries.some(r=>r.thumb)?124:0;
    function note(text="",error=false){
        $("note").hidden=!text;$("note").textContent=text;$("note").className=error?"error":"";
    }
    const pref="mintxmax.seeds.saveThumbs";
    try{$("photos").checked=localStorage.getItem(pref)!=="off";}catch{}
    $("photos").onchange=()=>{
        try{localStorage.setItem(pref,$("photos").checked?"on":"off");}catch{}
    };
    function photos(){
        try{return localStorage.getItem(pref)!=="off";}catch{return $("photos").checked;}
    }
    function historyKey(){return "mintxmax.seeds.v1."+state.id+"."+node.id;}
    function read(){
        const key=historyKey();
        if(storageId===key)return;
        storageId=key;entries=[];selected.clear();
        try{
            const list=JSON.parse(localStorage.getItem(key)||"[]");
            entries=list.slice(0,36).map(r=>({...r,snapshot:parse(r.snapshot)}));
        }catch{entries=[];}
    }
    function persist(){
        // Keep recent thumbnails first if the browser storage quota is low.
        for(const limit of [36,18,9,3,0]){
            try{
                const saved=entries.map((r,i)=>i<limit?r:{...r,thumb:""});
                localStorage.setItem(storageId,JSON.stringify(saved));
                if(limit<36)note("Storage low. Older thumbnails are session-only.",true);
                return;
            }catch{ /* Retry with fewer stored images. */ }
        }
        note("History storage unavailable. Results are session-only.",true);
    }
    function recent(){
        const strip=$("recent");
        strip.replaceChildren();
        const photos=entries.filter(r=>r.thumb).slice(0,3);
        strip.hidden=!photos.length;
        for(const row of photos){
            const seed=row.snapshot.seed;
            const item=button("","Restore and lock seed "+seed,()=>restore(row.snapshot));
            item.className="recentItem";
            item.setAttribute("aria-label",item.title);
            const picture=el("img");picture.alt="Result for seed "+seed;picture.src=row.thumb;
            item.append(picture,el("span",seed));
            if(row.batchSize>1)item.append(el("small",(row.index+1)+"/"+row.batchSize));
            strip.append(item);
        }
        if(photos.length&&node.graph&&node.setSize&&node.size){
            const minimum=(state.compact?174:312)+extraHeight();
            if(node.size[1]<minimum)node.setSize([Math.max(node.size[0],400),minimum]);
        }
    }
    function draw(){
        $("seed").value=state.seed;$("mode").value=state.mode;
        $("lock").textContent=state.locked?"Unlock":"Lock";
        $("lock").setAttribute("aria-pressed",String(state.locked));
        for(const id of ["seed","mode","new","secondary","roll2","amount"])$(id).disabled=state.locked;
        $("digits").value=state.digits;$("secondary").value=state.secondary;
        $("amount").value=state.strength;$("percent").textContent=Math.round(state.strength*100)+"%";
        $("options").textContent=state.compact?"Settings":"Compact";
        $("advanced").hidden=state.compact;
        $("history").textContent=entries.length?"History · "+entries.length:"History";
        $("previous").disabled=!entries.some(r=>r.snapshot.seed!==state.seed);
        recent();
        if(state.strength>0 && state.compact)note("Variation "+Math.round(state.strength*100)+"% · "+state.secondary);
    }
    function save(){
        note();draw();node.setDirtyCanvas?.(true,true);node.graph?.change?.();
    }
    function adjust(){
        if(!node.graph||!node.setSize)return;
        node.setSize([Math.max(node.size[0],400),(state.compact?174:312)+extraHeight()]);
    }
    mxPanel(root,"seed_controller");
    const widget=node.addDOMWidget(name,"MINTXMAX_SEED",host,{
        socketless:true,serialize:true,hideOnZoom:false,getMinHeight:()=>(state.compact?100:235)+extraHeight(),
        getValue:()=>JSON.stringify(state),
        setValue(value){if(value){state=parse(value);note();read();draw();}}
    });
    // The native queue lifecycle invokes this once per submission, before the
    // workflow snapshot and API inputs are serialized. Ordinary saves don't roll.
    widget.beforeQueued=({isPartialExecution=false}={})=>{
        if(isPartialExecution||node.mode===4||node.mode===2)return;
        state.seed=nextSeed(state);note();draw();node.setDirtyCanvas?.(true,true);
    };
    function edit(id){
        try{
            const value=exact($(id).value);
            state[id]=value;
            if(id==="seed")state.mode="fixed";
            save();
        }catch(error){draw();note(error.message,true);}
    }
    for(const id of ["seed","secondary"]){
        $(id).onchange=()=>edit(id);
        $(id).onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();$(id).blur();}};
    }
    $("mode").onchange=()=>{state.mode=$("mode").value;save();};
    $("digits").onchange=()=>{state.digits=Math.max(1,Math.min(19,Math.trunc($("digits").valueAsNumber)||16));save();};
    $("new").onclick=()=>{state.seed=roll(state.digits,state.seed);state.mode="fixed";save();};
    $("roll2").onclick=()=>{state.secondary=roll(state.digits,state.seed);save();};
    $("lock").onclick=()=>{state.locked=!state.locked;save();};
    $("options").onclick=()=>{state.compact=!state.compact;save();adjust();};
    $("amount").oninput=()=>{state.strength=Number($("amount").value);$("percent").textContent=Math.round(state.strength*100)+"%";};
    $("amount").onchange=save;
    $("copy").onclick=async()=>{
        try{await navigator.clipboard.writeText(state.seed);note("Seed copied");}
        catch{window.prompt("Copy this seed",state.seed);}
    };
    function restore(snapshot){
        state.seed=snapshot.seed;state.secondary=snapshot.secondary;state.strength=snapshot.strength;
        state.mode="fixed";state.locked=true;
        if(modal.open)modal.close();
        save();note("Restored and locked · variation "+Math.round(state.strength*100)+"%");
    }
    $("previous").onclick=()=>{
        const item=entries.find(r=>r.snapshot.seed!==state.seed);
        if(item)restore(item.snapshot);
    };
    function updateSummary(){
        $("summary").textContent=compare?"Saved outputs · other settings may differ":
            selected.size+" / 9 selected · choose two or more images to compare";
        $("compare").disabled=!compare&&selected.size<2;
        $("compare").textContent=compare?"Back":"Compare";
    }
    function history(){
        cards.replaceChildren();
        cards.className=compare?(selected.size>4?"compare many":"compare"):"";
        if(!entries.length)cards.append(el("small","No completed generations yet."));
        for(const row of entries){
            if(compare&&!selected.has(row.job))continue;
            const card=el("div","","card"),s=row.snapshot;
            const stamp=el("small",new Date(row.time).toLocaleString());
            const action=button("Restore","Restore seed and variation, then lock",()=>restore(s));
            const line=el("div","","line");
            const checkbox=el("input");checkbox.type="checkbox";checkbox.checked=selected.has(row.job);
            checkbox.setAttribute("aria-label","Compare "+s.seed);
            checkbox.disabled=!row.thumb;checkbox.hidden=compare;
            const toggle=()=>{
                if(!row.thumb||compare)return;
                if(selected.has(row.job))selected.delete(row.job);
                else if(selected.size<9)selected.add(row.job);
                checkbox.checked=selected.has(row.job);
                card.classList.toggle("checked",checkbox.checked);updateSummary();
            };
            checkbox.onchange=toggle;card.classList.toggle("checked",checkbox.checked);
            const pic=row.thumb?el("img","","picture"):el("span","Seed only","picture");
            if(row.thumb){
                pic.src=row.thumb;pic.alt="Output for seed "+s.seed;pic.loading="lazy";
                pic.onclick=toggle;
            }
            line.append(checkbox,el("strong",s.seed));
            card.append(pic,line,stamp);
            if(row.batchSize>1)card.append(el("small","Batch image "+(row.index+1)+" of "+row.batchSize));
            if(row.filename)pic.title=row.filename;
            if(s.strength>0)card.append(el("small",Math.round(s.strength*100)+"% · "+s.secondary));
            card.append(action);cards.append(card);
        }
        updateSummary();
    }
    $("history").onclick=()=>{read();$("photos").checked=photos();compare=false;selected.clear();history();modal.showModal();};
    $("close").onclick=()=>modal.close();
    $("compare").onclick=()=>{compare=!compare;history();};
    $("clear").onclick=()=>{
        if(!confirm("Clear this controller's browser history? Saved images on disk are unchanged."))return;
        sequence++;entries=[];selected.clear();compare=false;persist();draw();history();
    };
    async function completed(event){
        const jobId=event.detail?.prompt_id;
        if(!jobId||removed||!node.graph)return;
        const seq=sequence,owner=state.id,sourceId=String(node.id),time=Date.now();
        const obsolete=()=>removed||seq!==sequence||owner!==state.id||String(node.id)!==sourceId;
        try{
            const job=await jobResult(jobId);
            if(obsolete())return;
            const match=receipt(job,sourceId,owner);
            if(!match)return;
            const rows=[];
            const groups=photos()&&match.images.length?match.images:[{files:[],index:0,size:1}];
            for(const group of groups){
                if(obsolete())return;
                let thumb="",filename="";
                for(const file of group.files){
                    try{
                        thumb=await thumbnail(file);
                        filename=file.filename;
                        break;
                    }catch{ /* Try the corresponding preview if the saved file expired. */ }
                }
                rows.push({job:rows.length?jobId+":"+rows.length:jobId,run:jobId,
                    time,thumb,filename,index:group.index,batchSize:group.size,snapshot:match.snapshot});
            }
            if(obsolete())return;
            read();
            entries=[...rows,...entries.filter(r=>(r.run||r.job)!==jobId)]
                .sort((a,b)=>b.time-a.time).slice(0,36);
            recent();
            for(const id of selected)if(!entries.some(r=>r.job===id))selected.delete(id);
            persist();
            // A queued result must not overwrite a seed being edited for the next run.
            $("history").textContent="History · "+entries.length;
            $("previous").disabled=!entries.some(r=>r.snapshot.seed!==state.seed);
            if(modal.open)history();
        }catch{if(!obsolete())note("Run history unavailable. Check the ComfyUI connection.",true);}
    }
    const configure=node.onConfigure,added=node.onAdded,remove=node.onRemoved;
    function attach(){
        removed=false;read();draw();
        api.addEventListener("execution_success",completed);
    }
    node.onAdded=function(...args){
        const ret=added?.apply(this,args);attach();return ret;
    };
    node.onConfigure=function(...args){
        const ret=configure?.apply(this,args);read();draw();return ret;
    };
    node.onRemoved=function(...args){
        removed=true;sequence++;api.removeEventListener("execution_success",completed);
        if(modal.open)modal.close();
        return remove?.apply(this,args);
    };
    for(const type of ["pointerdown","mousedown","click","dblclick","keydown","keyup","wheel","copy","paste"])
        host.addEventListener(type,e=>e.stopPropagation());
    if(node.graph)attach();else draw();
    return {widget,minWidth:380,minHeight:170};
}
app.registerExtension({
    name:"Mintxmax.SeedController",
    getCustomWidgets(){return {MINTXMAX_SEED:controller};},
    nodeCreated(node){
        if(node.comfyClass===TYPE)node.setSize([Math.max(426,node.size[0]),Math.max(174,node.size[1])]);
    }
});
