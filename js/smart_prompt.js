import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const key="mintxmax.smartPrompt.v1.";
const read=(group)=>{
    try{
        const items=JSON.parse(localStorage.getItem(key+group));
        return Array.isArray(items)?items.filter(x=>typeof x?.text==="string"&&typeof x.name==="string"):[];
    }catch{return [];}
};
function make(tag,text="",cls=""){
    const el=document.createElement(tag);
    el.textContent=text;el.className=cls;return el;
}
function button(label,fn){
    const b=make("button",label);b.type="button";b.onclick=fn;return b;
}
function profile(node,selection){
    if(selection!=="auto")return selection;
    if(!node.graph)return null;
    try{
        const types=(node.getOutputNodes?.(0)||[]).map(n=>n.comfyClass||n.type);
        if(types.some(t=>t==="MintxmaxQwenImageEncoder"||/^TextEncodeQwenImage/.test(t)))return "qwen";
        if(types.includes("CLIPTextEncodeSDXL"))return "clip";
    }catch{ /* The graph can be temporarily detached during restoration. */ }
    return null;
}
function smartPrompt(node,name){
    const host=make("div");
    host.style.cssText="position:relative;width:100%;height:100%;min-width:0;pointer-events:auto";
    const root=host.attachShadow({mode:"open"});
    root.innerHTML=`
    <style>
    *{box-sizing:border-box;scrollbar-width:thin;scrollbar-color:#46594f transparent}
    #dock{position:absolute;inset:0}
    main,dialog{--mint:#99edca;--muted:#b2bfb8;font:12px/1.4 system-ui,sans-serif;color-scheme:dark;
      color:#eef6f2;background:#161c19;border:1px solid #36463e;border-radius:11px}
    main{height:100%;display:flex;flex-direction:column;gap:7px;padding:9px;overflow:auto}
    header,footer,nav,.line{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
    header strong{color:var(--mint);font-size:10px;letter-spacing:1.35px;margin-right:auto}
    button,select,input{font:inherit;font-size:11px;cursor:pointer;color:inherit;border-radius:6px;
      border:1px solid #394940;padding:5px 7px;background:#232c27;min-width:0}
    button:hover,select:hover{background:#34453b}
    button:focus-visible,input:focus,textarea:focus,select:focus{outline:1px solid var(--mint);outline-offset:-1px}
    button:disabled{opacity:.4;cursor:default}
    .accent{color:var(--mint);border-color:#486957}
    textarea,input{background:#101512;cursor:text;user-select:text}
    textarea{display:block;width:100%;flex:1;min-height:84px;resize:none;padding:11px;border:1px solid #344139;
      color:#f2f6f3;border-radius:8px;font:14px/1.55 system-ui,sans-serif;tab-size:4}
    textarea::placeholder{color:#84948b}
    footer,small{color:var(--muted);font-size:11px}footer{font-variant-numeric:tabular-nums}
    #stats{margin-right:auto}#tokens{color:var(--mint)}#hint{color:#f3c284;font-size:11px}
    #find input,#saveName,#filter{flex:1;min-width:80px}
    dialog{margin:auto;padding:14px;width:min(500px,94vw);max-width:100vw;max-height:86vh;overscroll-behavior:contain}
    dialog::backdrop{background:#060907bf}#writing{width:min(920px,94vw);height:82vh;padding:0}
    #writing.full{inset:0;width:100vw;height:100dvh;max-height:100dvh;border:0;border-radius:0;margin:0}
    #writing main{padding:clamp(14px,3vw,36px);gap:12px}#writing textarea{padding:clamp(15px,3vw,44px)}
    #writing button,#writing select{font-size:13px;padding:7px 10px}
    #library .line{margin:9px 0}#saved{max-height:46vh;overflow:auto;overscroll-behavior:contain}
    .entry{display:flex;gap:6px;margin:6px 0;align-items:center}
    .entry button:first-child{flex:1;text-align:left;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    .entry small{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    #library b{flex:1}#libraryStatus{color:#ffcc94}
    [hidden]{display:none!important}
    </style>
    <div id="dock"><main id="panel">
      <header><strong>MINTXMAX</strong>
        <button id="history">History</button><button id="presets">Presets</button>
        <button id="expand" title="Open a larger editor">Expand</button>
        <button id="full" class="accent">Full screen</button><button id="done" hidden>Done</button>
      </header>
      <nav>
        <button id="undo" title="Undo" aria-label="Undo">↶</button><button id="redo" title="Redo" aria-label="Redo">↷</button>
        <button id="copy">Copy</button><button id="paste">Paste</button><button id="clear">Clear</button>
        <button id="search" title="Find and replace">Find</button>
        <select id="ref" class="accent" aria-label="Insert reference image tag"><option value="">+ Image</option></select>
        <button id="smaller" aria-label="Smaller type">A−</button><button id="larger" aria-label="Larger type">A+</button>
      </nav>
      <div id="find" class="line" hidden>
        <input id="needle" placeholder="Find" aria-label="Find text"><input id="replacement" placeholder="Replace with" aria-label="Replacement">
        <small id="matches"></small><button id="next">Next</button><button id="one">Replace</button>
        <button id="all">All</button><button id="closeFind" aria-label="Close search">×</button>
      </div>
      <textarea id="text" aria-label="Positive prompt" placeholder="Write your prompt…" spellcheck="false"></textarea>
      <footer><span id="stats"></span><span id="tokens" title="Editor text only. Excludes wired text, triggers, system templates and vision tokens."></span>
        <select id="profile" aria-label="Tokenizer"><option value="auto">Auto</option><option value="qwen">Qwen</option><option value="clip">CLIP-L</option></select>
      </footer>
      <div id="hint" role="status" hidden></div>
    </main></div>
    <dialog id="writing"></dialog>
    <dialog id="library">
      <header><b id="libTitle"></b><button id="dismiss">Close</button></header>
      <div id="presetBar" class="line"><input id="saveName" placeholder="Preset name" maxlength="90"><button id="store" class="accent">Save current</button></div>
      <div class="line"><input id="filter" type="search" placeholder="Search saved prompts"><button id="clearHistory">Clear history</button></div>
      <label id="historyPref"><input type="checkbox" id="remember"> Save prompt history on this browser</label><div id="saved"></div><small id="libraryStatus" role="status"></small>
      <small>Stored in this browser on this site. Loading an entry replaces the editor text. Undo restores it.</small>
    </dialog>`;
    const $=id=>root.getElementById(id);
    const area=$("text"),panel=$("panel"),writing=$("writing"),library=$("library");
    let font=14,tokenTimer,historyTimer,seq=0,controller,group="history",lastEdit=0;
    let previous="",before=null,dirty=false,disposed=false;
    const past=[],future=[];
    const segmenter=typeof Intl.Segmenter==="function"?new Intl.Segmenter(undefined,{granularity:"word"}):null;
    function message(s=""){$("hint").hidden=!s;$("hint").textContent=s;}
    function write(kind,entries){
        try{localStorage.setItem(key+kind,JSON.stringify(entries));return true;}
        catch{
            const msg="Browser storage unavailable or full. Save the workflow to keep this prompt.";
            message(msg);$("libraryStatus").textContent=msg;return false;
        }
    }
    function record(text){
        if(!text.trim())return;
        try{if(localStorage.getItem(key+"remember")==="off")return;}catch{return;}
        const items=read("history").filter(x=>x.text!==text);
        items.unshift({name:new Date().toLocaleString(),text});
        write("history",items.slice(0,30));
    }
    function snapshot(){
        return {text:area.value,start:area.selectionStart,end:area.selectionEnd};
    }
    function commitHistory(){
        clearTimeout(historyTimer);
        if(dirty){record(area.value);dirty=false;}
    }
    function prefs(){
        node.properties.mxSmartPrompt={font,profile:$("profile").value};
        node.graph?.change?.();node.setDirtyCanvas?.(true,true);
    }
    function tokenCount(){
        const ticket=++seq;
        clearTimeout(tokenTimer);controller?.abort();
        const kind=profile(node,$("profile").value),text=area.value;
        const label=kind==="qwen"?"Qwen":"CLIP-L";
        if(!kind){$("tokens").textContent="Select tokenizer";return;}
        if(!text){$("tokens").textContent=label+" · 0 tokens";return;}
        if([...text].length>65536){$("tokens").textContent="Count limit reached";return;}
        $("tokens").textContent=label+" · …";
        tokenTimer=setTimeout(async()=>{
            if(disposed||ticket!==seq)return;
            controller=new AbortController();
            try{
                const res=await api.fetchApi("/mintxmax/prompt/tokens",{method:"POST",headers:{"Content-Type":"application/json"},
                    body:JSON.stringify({profile:kind,text}),signal:controller.signal});
                if(!res.ok)throw Error();
                const data=await res.json();
                if(ticket===seq)$("tokens").textContent=label+" · "+data.tokens+" tokens";
            }catch{if(ticket===seq)$("tokens").textContent=label+" · unavailable";}
        },380);
    }
    function matches(){
        const q=$("needle").value;
        $("matches").textContent=q?String(area.value.split(q).length-1):"";
    }
    function update(){
        const value=area.value;
        let count=0;
        if(segmenter&&value.length<20000){
            for(const word of segmenter.segment(value))if(word.isWordLike)count++;
        }else count=(value.match(/\S+/gu)||[]).length;
        $("stats").textContent=[...value].length+" chars · "+count+" words";
        $("undo").disabled=!past.length;$("redo").disabled=!future.length;
        if(!$("find").hidden)matches();
        tokenCount();
    }
    function changed(){
        previous=area.value;dirty=true;before=null;
        clearTimeout(historyTimer);historyTimer=setTimeout(commitHistory,2000);
        message();update();prefs();
    }
    function remember(s){
        if(past.at(-1)?.text!==s.text)past.push(s);
        if(past.length>80)past.shift();
        future.length=0;
    }
    function restore(s){
        area.value=s.text;area.focus();area.setSelectionRange(s.start,s.end);
        lastEdit=0;changed();
    }
    function edit(text,start=0,end=area.value.length){
        const s=snapshot();
        const next=s.text.slice(0,start)+text+s.text.slice(end);
        if(s.text===next)return;
        remember(s);
        const pos=start+text.length;
        restore({text:next,start:pos,end:pos});
    }
    function insert(text){edit(text,area.selectionStart,area.selectionEnd);}
    function travel(from,to){
        if(!from.length)return;
        to.push(snapshot());restore(from.pop());
    }
    $("undo").onclick=()=>travel(past,future);
    $("redo").onclick=()=>travel(future,past);
    area.onbeforeinput=e=>{
        if(e.inputType==="historyUndo"||e.inputType==="historyRedo"){
            e.preventDefault();$(e.inputType==="historyUndo"?"undo":"redo").click();return;
        }
        before=snapshot();
    };
    area.oninput=e=>{
        if(previous===area.value)return;
        const now=Date.now();
        if(now-lastEdit>600||e.inputType!=="insertText"||future.length)
            remember(before||{text:previous,start:previous.length,end:previous.length});
        lastEdit=e.inputType==="insertText"?now:0;
        changed();
    };
    area.onblur=()=>{lastEdit=0;};
    $("copy").onclick=async()=>{
        const s=snapshot();
        try{
            await navigator.clipboard.writeText(s.start===s.end?s.text:s.text.slice(s.start,s.end));
            message("Copied");
        }catch{
            area.focus();if(s.start===s.end)area.select();
            message("Press Ctrl+C or ⌘C to copy.");
        }
    };
    $("paste").onclick=async()=>{
        try{const value=await navigator.clipboard.readText();if(value)insert(value);}
        catch{area.focus();message("Press Ctrl+V or ⌘V to paste.");}
    };
    $("clear").onclick=()=>{record(area.value);edit("");};
    function fontSize(n){
        font=Math.max(11,Math.min(34,n));
        area.style.fontSize=font+"px";
    }
    $("smaller").onclick=()=>{fontSize(font-1);prefs();};
    $("larger").onclick=()=>{fontSize(font+1);prefs();};
    $("profile").onchange=()=>{prefs();tokenCount();};
    for(let i=1;i<=16;i++)$("ref").append(new Option("Image "+i,"<image"+i+">"));
    $("ref").onchange=()=>{
        if($("ref").value)insert($("ref").value);
        $("ref").value="";
    };
    function find(show){
        $("find").hidden=!show;
        if(show){
            const s=snapshot();
            if(s.start!==s.end)$("needle").value=s.text.slice(s.start,s.end);
            matches();$("needle").focus();$("needle").select();
        }else area.focus();
    }
    function next(){
        const q=$("needle").value;
        if(!q)return;
        let i=area.value.indexOf(q,area.selectionEnd);
        if(i<0)i=area.value.indexOf(q);
        if(i>=0){area.focus();area.setSelectionRange(i,i+q.length);}
    }
    $("search").onclick=()=>find($("find").hidden);
    $("closeFind").onclick=()=>find(false);
    $("needle").oninput=matches;
    $("needle").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();next();}};
    $("next").onclick=next;
    $("one").onclick=()=>{
        const q=$("needle").value;
        if(!q)return;
        if(area.value.slice(area.selectionStart,area.selectionEnd)!==q)next();
        if(area.value.slice(area.selectionStart,area.selectionEnd)===q)insert($("replacement").value);
    };
    $("all").onclick=()=>{
        const q=$("needle").value;
        if(q)edit(area.value.split(q).join($("replacement").value));
    };
    function showEditor(full){
        const s=snapshot();
        if(!writing.open){writing.append(panel);writing.showModal();}
        writing.classList.toggle("full",full);
        $("expand").hidden=!full;$("full").hidden=full;$("done").hidden=false;
        $("expand").textContent="Window";
        area.focus();area.setSelectionRange(s.start,s.end);
    }
    $("expand").onclick=()=>showEditor(false);
    $("full").onclick=()=>showEditor(true);
    $("done").onclick=()=>writing.close();
    writing.onclose=()=>{
        $("dock").append(panel);
        $("expand").hidden=$("full").hidden=false;
        $("expand").textContent="Expand";$("done").hidden=true;
        if(!disposed)area.focus();
    };
    function renderSaved(){
        const q=$("filter").value.toLowerCase();
        const list=$("saved");list.replaceChildren();
        for(const entry of read(group)){
            if(!(entry.name+" "+entry.text).toLowerCase().includes(q))continue;
            const row=make("div","","entry");
            const load=button(entry.name,()=>{
                const old=area.value;
                library.close();
                if(old!==entry.text){record(old);edit(entry.text);}
            });
            load.append(make("small",entry.text.slice(0,160)));
            const del=button("Delete",()=>{
                if(!confirm("Delete this saved entry?"))return;
                const keep=read(group).filter(x=>x.name!==entry.name||x.text!==entry.text);
                if(write(group,keep))renderSaved();
            });
            row.append(load,del);list.append(row);
        }
        if(!list.children.length)list.append(make("small",q?"No matching prompts.":"No entries yet."));
    }
    function openSaved(kind){
        commitHistory();group=kind;
        $("libTitle").textContent=kind==="history"?"Prompt history":"Prompt presets";
        $("libraryStatus").textContent="";
        $("presetBar").hidden=kind!=="presets";
        $("historyPref").hidden=$("clearHistory").hidden=kind!=="history";
        try{$("remember").checked=localStorage.getItem(key+"remember")!=="off";}catch{$("remember").checked=false;}
        $("saveName").value=$("filter").value="";
        renderSaved();library.showModal();
        $(kind==="presets"?"saveName":"filter").focus();
    }
    $("history").onclick=()=>openSaved("history");
    $("presets").onclick=()=>openSaved("presets");
    $("dismiss").onclick=()=>library.close();
    $("filter").oninput=renderSaved;
    $("store").onclick=()=>{
        const name=$("saveName").value.trim();
        if(!name||!area.value.trim()){$("libraryStatus").textContent="Enter a name and write a prompt first.";return;}
        const all=read("presets");
        if(all.some(e=>e.name===name)&&!confirm("Replace this preset?"))return;
        if(write("presets",[{name,text:area.value},...all.filter(e=>e.name!==name)])){
            $("libraryStatus").textContent="Saved.";$("saveName").value=$("filter").value="";renderSaved();
        }
    };
    $("remember").onchange=()=>{
        try{localStorage.setItem(key+"remember",$("remember").checked?"on":"off");}
        catch{$("libraryStatus").textContent="Browser storage unavailable.";}
    };
    $("clearHistory").onclick=()=>{
        if(confirm("Clear prompt history for this browser on this site?")&&write("history",[]))renderSaved();
    };
    panel.onkeydown=e=>{
        if(e.key==="Escape"&&!$("find").hidden){e.preventDefault();find(false);return;}
        if(!e.ctrlKey&&!e.metaKey)return;
        const k=e.key.toLowerCase();
        if(k==="f"||k==="h"){e.preventDefault();find(true);}
        if(e.target===area&&(k==="z"||k==="y")){
            e.preventDefault();$(k==="y"||e.shiftKey?"redo":"undo").click();
        }
    };
    for(const type of ["pointerdown","mousedown","click","dblclick","keydown","keyup","wheel","copy","cut","paste"])
        host.addEventListener(type,e=>e.stopPropagation());
    const widget=node.addDOMWidget(name,"MINTXMAX_PROMPT",host,{
        socketless:true,serialize:true,hideOnZoom:false,getMinHeight:()=>218,
        getValue:()=>area.value,
        setValue(v){
            area.value=typeof v==="string"?v:"";previous=area.value;
            dirty=false;past.length=0;future.length=0;lastEdit=0;before=null;
            update();
        }
    });
    const configure=node.onConfigure,connect=node.onConnectionsChange,removed=node.onRemoved,added=node.onAdded;
    node.onConfigure=function(...args){
        const result=configure?.apply(this,args);
        const p=this.properties?.mxSmartPrompt||{};
        fontSize(Number.isFinite(p.font)?p.font:14);
        $("profile").value=["qwen","clip"].includes(p.profile)?p.profile:"auto";
        queueMicrotask(update);return result;
    };
    node.onConnectionsChange=function(...args){
        const result=connect?.apply(this,args);queueMicrotask(tokenCount);return result;
    };
    node.onAdded=function(...args){
        const result=added?.apply(this,args);disposed=false;queueMicrotask(update);return result;
    };
    node.onRemoved=function(...args){
        disposed=true;commitHistory();++seq;clearTimeout(tokenTimer);controller?.abort();
        if(library.open)library.close();if(writing.open)writing.close();
        return removed?.apply(this,args);
    };
    fontSize(font);update();
    return {widget,minWidth:380,minHeight:320};
}
app.registerExtension({
    name:"Mintxmax.SmartPrompt",
    getCustomWidgets(){return {MINTXMAX_PROMPT:smartPrompt};},
    nodeCreated(node){
        if(node.comfyClass==="MintxmaxSmartPrompt")node.setSize([Math.max(466,node.size[0]),Math.max(380,node.size[1])]);
    }
});
