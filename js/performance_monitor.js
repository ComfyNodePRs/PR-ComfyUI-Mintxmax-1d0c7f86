import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";
import { mxPanel } from "./mx/theme.js";
import { begin, clock, cost, finish, progress, stage, step } from "./mx/performance.js";

const ID="MintxmaxPerformanceMonitor", clients=new Set(),history=[];
const now=()=>performance.now();
let live=null,stats={},session=null,tick,poll,flight,planRequest,fallback;
let lastPaint=0;
const valid=value=>Number.isFinite(value);
const unit=(n,u)=>valid(n)?n+u:"—";
const gib=n=>valid(n)?(n/1024).toFixed(2):"—";
const memory=(a,b)=>valid(a)&&valid(b)?gib(a)+" / "+gib(b)+" GiB":"—";
const usd=n=>valid(n)?"$"+n.toFixed(4):"—";
const elapsed=()=>Math.max(0,(Date.now()-(session??Date.now()))/1000);
function paint(force=false){
    if(!force&&now()-lastPaint<95)return;
    lastPaint=now();
    for(const update of clients)update();
}
async function sample(){
    if(flight||!clients.size||(!live&&document.hidden))return;
    const controller=flight=new AbortController(),run=live;
    const timeout=setTimeout(()=>controller.abort(),4000);
    try{
        const r=await api.fetchApi("/mintxmax/performance",{cache:"no-store",signal:controller.signal});
        if(!r.ok)throw Error();
        const data=await r.json();
        if(flight!==controller)return;
        stats=data;
        if(run&&live===run&&valid(data.used))run.peak=Math.max(run.peak??0,data.used);
    }catch{if(flight===controller)stats={}}
    finally{
        clearTimeout(timeout);
        if(flight===controller){flight=null;paint(true)}
    }
}
async function plan(run){
    planRequest?.abort();
    const controller=planRequest=new AbortController();
    try{
        const r=await api.fetchApi("/mintxmax/performance/plan?id="+encodeURIComponent(run.id),
            {cache:"no-store",signal:controller.signal});
        if(!r.ok)return;
        const data=await r.json();
        if(live!==run)return;
        Object.assign(run.types,data);run.plan=Object.keys(data);
    }catch{/* Optional plan. Step counts and the stopwatch remain available. */}
}
function end(state,data={}){
    if(!live||data.prompt_id&&data.prompt_id!==live.id)return;
    clearInterval(tick);clearTimeout(fallback);planRequest?.abort();
    history.unshift(finish(live,now(),data,state));history.length=Math.min(50,history.length);
    live=null;paint(true);
}
function receive(e){
    const d=e.detail??{},t=now();
    if(e.type==="execution_start"){
        if(live&&live.id===d.prompt_id)return;
        if(live)end("Incomplete");
        const types=Object.create(null);
        for(const n of app.graph?._nodes||[])types[n.id]=n.comfyClass||n.type;
        live=begin(d,t,types);plan(live);sample();
        tick=setInterval(()=>paint(),150);paint(true);return;
    }
    if(!live||d.prompt_id&&d.prompt_id!==live.id)return;
    if(e.type==="execution_success")return end("Complete",d);
    if(e.type==="execution_error")return end("Failed",d);
    if(e.type==="execution_interrupted")return end("Stopped",d);
    if(e.type==="reconnecting")return end("Disconnected");
    if(e.type==="execution_cached")for(const id of d.nodes||[])live.cached.add(String(id));
    if(e.type==="executing"){
        const id=typeof e.detail==="object"?e.detail?.node:e.detail;
        if(id==null){
            clearTimeout(fallback);
            fallback=setTimeout(()=>end("Incomplete"),1200);return;
        }
        if(!live.hasStates&&live.current!==null&&live.current!==String(id))
            step(live,live.current,t,0,1,true);
        step(live,id,t);
    }
    if(e.type==="progress_state"){
        live.hasStates=true;
        for(const [id,s] of Object.entries(d.nodes||{})){
            if(s.state==="running"||s.state==="finished")
                step(live,id,t,s.value,s.max,s.state==="finished");
        }
    }
    if(e.type==="progress")step(live,d.node??live.current,t,d.value,d.max);
    if(e.type==="executed"){
        const imgs=d.output?.mintxmax_frames??d.output?.images;
        if(Array.isArray(imgs)&&!live.cached.has(String(d.node)))live.images=Math.max(live.images,imgs.length);
    }
    paint();
}
const events=["execution_start","execution_success","execution_error","execution_interrupted",
    "execution_cached","executing","executed","progress","progress_state","reconnecting"];
function subscribe(fn){
    if(clients.has(fn))return;
    session??=Date.now();
    clients.add(fn);
    if(clients.size===1){
        for(const e of events)api.addEventListener(e,receive);
        sample();poll=setInterval(sample,2000);
    }
    fn();
}
function unsubscribe(fn){
    if(!clients.delete(fn)||clients.size)return;
    for(const e of events)api.removeEventListener(e,receive);
    clearInterval(tick);clearInterval(poll);clearTimeout(fallback);
    flight?.abort();flight=null;planRequest?.abort();live=null;stats={};
}
function mount(node){
    const host=document.createElement("div"),root=host.attachShadow({mode:"open"});
    host.style.cssText="width:100%;height:100%;pointer-events:auto";
    root.innerHTML=`<style>
    main{height:100%;display:flex;flex-direction:column;gap:6px;padding:8px}
    header,footer,nav{display:flex;align-items:center;justify-content:space-between;gap:6px}
    time{font:600 24px var(--mono);color:var(--mx-gold)}
    progress{width:100%;height:6px;accent-color:var(--mx-blue);flex:none}
    #task{flex:1;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;min-width:50px}
    section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
    section div{display:flex;flex-direction:column;background:var(--mx-canvas);padding:6px 8px;border-radius:6px}
    output{font:500 12px var(--mono);color:var(--mx-white);overflow-wrap:anywhere}
    small{color:var(--mx-muted)}#budgetWarn{color:var(--mx-gold)}
    dialog{width:min(710px,95vw);height:min(760px,90vh)}
    nav{margin:12px 0}input{width:94px}article{margin:12px 0;overflow-wrap:anywhere}
    #bars{display:flex;height:70px;align-items:end;gap:4px;background:var(--mx-canvas);padding:6px}
    #bars button{flex:1;min-height:4px;padding:0;border:0;background:var(--mx-blue)}
    #bars button.on{background:var(--mx-gold)}
    #runs{display:flex;gap:4px;overflow:auto;margin:8px 0}#runs button{flex:none}
    .row{display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid var(--mx-line)}
    .row span{min-width:0;overflow-wrap:anywhere}.row output{flex:none}
    </style>
    <main>
      <header><time id="clock">00:00.0</time><b id="state">Ready</b><button id="details">History</button></header>
      <header><small id="task">Waiting for execution</small><output id="pct"></output></header>
      <progress id="progress" value="0" max="1"></progress>
      <section>
        <div><small>GPU · temperature</small><output id="gpu"></output></div>
        <div><small>VRAM · used / total</small><output id="vram"></output></div>
        <div><small>System RAM</small><output id="ram"></output></div>
        <div><small>Previous · average</small><output id="avg"></output></div>
      </section>
      <footer><small id="speed"></small><output id="price"></output></footer>
      <small id="budgetWarn" hidden></small>
    </main>
    <dialog>
      <header><b>Performance history</b><button id="export">Export JSON</button><button id="close">Done</button></header>
      <nav><label>USD / hour <input id="rate" type="number" min="0" step=".001"></label>
      <label>Budget USD <input id="budget" type="number" min="0" step=".01"></label>
      <button id="reset">Reset session</button></nav>
      <output id="session"></output><br>
      <small>Session includes idle time since opening the monitor or resetting. Zero disables the budget warning. Estimates use the current rate.</small>
      <article id="bars" aria-label="Elapsed seconds, oldest first"></article>
      <div id="runs"></div><article id="breakdown"></article>
      <small>Times per node are browser estimates. Peak VRAM is sampled. Image count uses the largest observed output batch.</small>
    </dialog>`;
    mxPanel(root,"performance_monitor");
    const $=id=>root.getElementById(id),dialog=root.querySelector("dialog");
    const put=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value};
    let rate=.314,budget=0,selected=null,shown;
    function restore(){
        const config=node.properties?.mxPerformance;
        rate=valid(config?.rate)&&config.rate>=0?config.rate:.314;
        budget=valid(config?.budget)&&config.budget>=0?config.budget:0;
        $("rate").value=rate;$("budget").value=budget;shown=null;
    }
    function report(r){
        const amount=cost(r.seconds,rate);
        return {...r,computeUSD:amount,perImageUSD:r.images?amount/r.images:null};
    }
    function details(){
        const box=$("breakdown"),bars=$("bars"),runs=$("runs");
        box.replaceChildren();bars.replaceChildren();runs.replaceChildren();
        if(!history.length){box.textContent="No completed runs in this browser session.";return}
        if(!history.includes(selected))selected=history[0];
        const high=Math.max(.001,...history.map(r=>r.seconds));
        for(const r of history){
            const time=new Date(r.at).toLocaleTimeString();
            const btn=document.createElement("button");btn.textContent=time+" · "+clock(r.seconds);
            btn.onclick=()=>{selected=r;details()};btn.classList.toggle("on",r===selected);runs.append(btn);
            const bar=document.createElement("button");bar.style.height=100*r.seconds/high+"%";
            bar.title=btn.textContent;bar.setAttribute("aria-label",bar.title);bar.onclick=btn.onclick;
            bar.classList.toggle("on",r===selected);bars.prepend(bar);
        }
        function row(key,value){
            const line=document.createElement("div"),name=document.createElement("span"),out=document.createElement("output");
            line.className="row";name.textContent=key;out.textContent=value;
            line.append(name,out);box.append(line);
        }
        const r=report(selected);
        row(r.state+" · "+r.cached+" cached",clock(r.seconds));
        row("Run estimate · per image",usd(r.computeUSD)+" · "+usd(r.perImageUSD));
        row("Peak VRAM",valid(r.peak)?gib(r.peak)+" GiB":"—");
        for(const [key,value] of Object.entries(r.stages))row(key,clock(value));
        if(r.rows.length){
            const slow=r.rows[0];
            row("Longest node · #"+slow.id+" "+slow.type,clock(slow.seconds));
            for(const item of r.rows)row("#"+item.id+" "+item.type,
                (item.ips?item.ips.toFixed(2)+" it/s · ":"")+item.seconds.toFixed(2)+" s");
        }
    }
    function update(){
        const latest=history[0],ok=history.filter(r=>r.state==="Complete");
        const seconds=live?(now()-live.start)/1000:latest?.seconds??0;
        put("state",live?"Running":latest?.state??"Ready");
        put("clock",clock(seconds));
        const part=live?progress(live):latest?.state==="Complete"?1:0;
        if(part==null)$("progress").removeAttribute("value");else $("progress").value=part;
        put("pct",part==null?"Estimating":"≈ "+Math.round(100*part)+"%");
        const n=live?.nodes.get(live.current),type=live?.types[live.current]||"Node";
        const task=live?(n?"#"+n.id+" "+type+(n.max>1?" · "+n.value+"/"+n.max:""):"Preparing workflow"):
            latest?"Last run · "+new Date(latest.at).toLocaleTimeString():"Waiting for execution";
        put("task",task);$("task").title=task;
        put("gpu",unit(stats.gpu,"%")+" · "+unit(stats.temp," °C"));
        put("vram",memory(stats.used,stats.total));put("ram",memory(stats.ram,stats.ramTotal));
        const mean=ok.length?ok.reduce((a,b)=>a+b.seconds,0)/ok.length:null;
        put("avg",clock(ok[live||latest?.state!=="Complete"?0:1]?.seconds)+" · "+clock(mean));
        const speed=n&&stage(type)==="Sampling"&&n.value>0&&n.max>1&&n.end==null?n.value/Math.max(.001,(now()-n.start)/1000):null;
        const eta=part>0&&part<1?seconds*(1-part)/part:null;
        put("speed",speed?speed.toFixed(2)+" it/s · step ETA "+clock((n.max-n.value)/speed):
            live?"Run ETA "+clock(eta):"Peak "+(valid(latest?.peak)?gib(latest.peak)+" GiB":"—"));
        put("price","Run ≈ "+usd(cost(seconds,rate)));
        const total=cost(elapsed(),rate);
        $("budgetWarn").hidden=!(budget>0&&total>=budget);
        if(!$("budgetWarn").hidden)put("budgetWarn","Session budget reached · "+usd(total));
        if(dialog.open){
            $("reset").disabled=!!live;
            put("session","Session "+clock(elapsed())+" · "+usd(total)+" · "+history.length+" runs");
            if(shown!==latest){shown=latest;selected=latest;details()}
        }
    }
    $("details").onclick=()=>{dialog.showModal();selected=history[0];shown=history[0];details();update()};
    $("close").onclick=()=>dialog.close();
    $("rate").onchange=$("budget").onchange=()=>{
        const a=$("rate").valueAsNumber,b=$("budget").valueAsNumber;
        if(valid(a)&&a>=0&&valid(b)&&b>=0){
            node.properties.mxPerformance={rate:a,budget:b};node.graph?.change?.();
        }
        restore();update();
    };
    $("reset").onclick=()=>{
        if(live||!confirm("Clear this tab’s monitor history and restart the cost clock?"))return;
        session=Date.now();history.length=0;selected=null;details();update();
    };
    $("export").onclick=()=>{
        const reportData={rateUSD:rate,budgetUSD:budget,sessionSeconds:elapsed(),sessionUSD:cost(elapsed(),rate),
            runs:history.map(report)};
        const url=URL.createObjectURL(new Blob([JSON.stringify(reportData,null,2)],{type:"application/json"}));
        const link=document.createElement("a");link.href=url;link.download="Mintxmax-benchmark.json";
        dialog.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
    };
    node.addDOMWidget("performance","MINTXMAX_MONITOR",host,{serialize:false,hideOnZoom:false,getMinHeight:()=>258});
    const add=node.onAdded,remove=node.onRemoved,configure=node.onConfigure;
    node.onAdded=function(...args){const result=add?.apply(this,args);subscribe(update);return result};
    node.onConfigure=function(...args){const result=configure?.apply(this,args);restore();update();return result};
    node.onRemoved=function(...args){unsubscribe(update);if(dialog.open)dialog.close();return remove?.apply(this,args)};
    node.setSize([Math.max(380,node.size[0]),Math.max(280,node.size[1])]);
    restore();update();if(node.graph)subscribe(update);
}
app.registerExtension({name:"Mintxmax.PerformanceMonitor",nodeCreated(node){
    if(node.comfyClass===ID)mount(node);
}});
