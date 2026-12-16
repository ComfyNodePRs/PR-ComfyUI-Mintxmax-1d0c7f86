import { app } from "../../scripts/app.js";

const ID = "MintxmaxResolutionManager";
const presets = [
    ["1:1",1024,1024,"Product photography"],
    ["4:5",1024,1280,"Instagram posts"],
    ["9:16",864,1536,"Stories and Reels"],
    ["16:9",1536,864,"YouTube thumbnails"],
    ["3:2",1248,832,"Photography"],
    ["2:3",832,1248,"Fashion photography"],
    ["4:3",1152,864,"Editorial layouts"],
    ["21:9",1792,768,"Cinematic banners"]
];
const profiles = {qwen21:[64,16,32],sd:[4,8,8],sd3_flux:[16,8,16],flux2:[128,16,16]};
const defaults = ()=>({width:1376,height:768,batch:1,profile:"qwen21",snap:"auto"});
const sizeKey = (w,h)=>Math.min(w,h)+"x"+Math.max(w,h);
const side = n=>Number.isInteger(n)&&n>0&&n<=16384;
const gcd = (a,b)=>b?gcd(b,a%b):a;
function geometry(s){
    const [channels,stride,alignment]=profiles[s.profile];
    const step=s.snap===0?0:Math.max(alignment,Number(s.snap)||0);
    const round=n=>step?Math.max(step,Math.round(n/step)*step):n;
    const w=round(s.width),h=round(s.height),d=gcd(w,h);
    const ratio=w/d+":"+h/d;
    const error=(w%alignment||h%alignment)?"Use multiples of "+alignment+" or enable Auto snap.":
        (w*h*s.batch*channels*4/stride**2>512*1024**2?"Empty latent exceeds 512 MiB. Reduce size or batch.":"");
    return {w,h,step,ratio,channels,stride,alignment,error};
}
function element(tag,text="",cls=""){
    const e=document.createElement(tag);e.textContent=text;e.className=cls;return e;
}
function button(label,title,action){
    const b=element("button",label);b.type="button";b.title=title;b.setAttribute("aria-label",title);b.onclick=action;return b;
}
function manager(node,name){
    const host=element("div");
    host.style.cssText="position:relative;width:100%;height:100%;pointer-events:auto";
    const root=host.attachShadow({mode:"open"});
    root.innerHTML=`
    <style>
    *{box-sizing:border-box;scrollbar-width:thin;scrollbar-color:#46594f transparent}
    main{position:absolute;inset:0;display:flex;flex-direction:column;gap:8px;padding:10px;overflow:auto;
      overscroll-behavior:contain;font:12px/1.35 system-ui,sans-serif;color:#edf6f1;background:#171d1a;
      border:1px solid #36463e;border-radius:11px;--mint:#99edca;--muted:#afc0b7;color-scheme:dark}
    header,footer,nav,.row,.saved{display:flex;align-items:center;gap:5px}
    strong{font-size:10px;letter-spacing:1.35px;color:var(--mint)}
    small,label{font-size:11px;color:var(--muted)}.grow,label{flex:1;min-width:0}
    header span{font-variant-numeric:tabular-nums;font-size:11px}
    input,button,select{font:inherit;color:#eaf4ee;background:#242d28;border:1px solid #37463e;
      border-radius:6px;min-width:0;padding:5px 7px;cursor:pointer}
    input,select{width:100%;display:block;margin-top:3px;font-size:12px}
    input{background:#101512;cursor:text;font-variant-numeric:tabular-nums}
    button:hover,select:hover{background:#35473e}
    button:focus-visible,select:focus,input:focus{outline:1px solid var(--mint)}
    button[aria-pressed=true],.accent{color:var(--mint);border-color:#5d9d80;background:#21392f}
    .row{align-items:flex-end}.row button{height:29px}
    #profileBox{flex:1.8}
    #ratios{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
    #ratios button{display:flex;align-items:center;justify-content:center;gap:5px;height:39px;font-size:11px;padding:3px}
    .shape{border:1px solid currentColor;border-radius:2px;display:inline-block;background:#9ceeca12;flex:none}
    #measure{color:var(--mint);font-weight:600;font-variant-numeric:tabular-nums}
    #summary{background:#101512;border-radius:7px;padding:6px 8px}
    #message{display:block;font-size:11px;color:var(--muted);margin-top:3px}
    #message.error{color:#ffc08b}
    nav{border-top:1px solid #334039;padding-top:7px}
    nav button,.saved button{font-size:11px}
    #sizes{overflow:auto;overscroll-behavior:contain;min-height:65px;flex:1}
    .saved{margin-bottom:4px}.saved button{padding:4px 7px}
    .size{text-align:left;flex:1;display:flex;align-items:center;gap:8px;font-variant-numeric:tabular-nums}
    .star[aria-pressed=true]{color:#f7d289;border-color:#65553b;background:#342f22}
    .saved small{margin-left:auto}
    </style>
    <main>
      <header><strong class="grow">MINTXMAX</strong><span id="orientation"></span><span id="ratio"></span></header>
      <div id="ratios"></div>
      <div class="row">
        <label>Width<input id="w" type="number" min="1" max="16384" step="1"></label>
        <button id="lock" title="Lock requested aspect ratio">Lock</button>
        <button id="swap" title="Swap width and height" aria-label="Swap width and height">⇄</button>
        <label>Height<input id="h" type="number" min="1" max="16384" step="1"></label>
      </div>
      <div class="row">
        <label id="profileBox">Model profile<select id="profile">
          <option value="qwen21">Qwen Image 2.1</option>
          <option value="sd">SD 1.x / SDXL</option>
          <option value="sd3_flux">SD3 / FLUX.1</option>
          <option value="flux2">FLUX.2</option>
        </select></label>
        <label>Snap<select id="snap"><option value="auto">Auto</option><option value="0">Off</option>
          <option value="8">8 px</option><option value="16">16 px</option>
          <option value="32">32 px</option><option value="64">64 px</option></select></label>
        <label>Batch<input type="number" id="batch" min="1" max="64" step="1"></label>
      </div>
      <div id="summary"><footer><span class="grow" id="measure"></span><small id="mp"></small></footer>
        <span id="message" role="status"></span></div>
      <nav><button id="saved">Saved</button><button id="favs">★ Favourites</button>
        <span class="grow"></span><button id="add" class="accent">+ Save size</button></nav>
      <div id="sizes"></div>
    </main>`;
    const $=id=>root.getElementById(id);
    let state=defaults(),sizes=[],stars=new Set(),lock=null,onlyFav=false;
    const widget=node.addDOMWidget(name,"MINTXMAX_RESOLUTION",host,{
        socketless:true,serialize:true,hideOnZoom:false,getMinHeight:()=>380,
        getValue:()=>JSON.stringify(state),
        setValue(raw){
            if(!raw)return;
            const s=typeof raw==="string"?JSON.parse(raw):raw;
            if(!side(s.width)||!side(s.height)||!Object.hasOwn(profiles,s.profile)||
               !Number.isInteger(s.batch)||s.batch<1||s.batch>64||!["auto",0,8,16,32,64].includes(s.snap))
                throw Error("Invalid Mintxmax resolution settings.");
            state={width:s.width,height:s.height,profile:s.profile,batch:s.batch,snap:s.snap};
            draw();
        }
    });
    function shape(w,h,n=20){
        const box=element("span","","shape"),scale=n/Math.max(w,h);
        box.style.width=Math.max(3,Math.round(w*scale))+"px";
        box.style.height=Math.max(3,Math.round(h*scale))+"px";
        return box;
    }
    function message(text,error=false){
        $("message").textContent=text;$("message").className=error?"error":"";
    }
    function pressed(b,active){b.setAttribute("aria-pressed",String(active));}
    function save(){
        node.properties.mxResolution={sizes:sizes.map(pair=>pair.slice()),stars:[...stars],lock,onlyFav};
        draw();node.setDirtyCanvas?.(true,true);node.graph?.change?.();
    }
    function choose(w,h){
        state.width=w;state.height=h;
        if(lock)lock=[w,h];
        save();
    }
    function drawSizes(){
        const list=$("sizes"),scroll=list.scrollTop;
        list.replaceChildren();
        const visible=onlyFav?sizes.filter(([w,h])=>stars.has(sizeKey(w,h))):sizes;
        for(const pair of visible){
            const [w,h]=pair,key=sizeKey(w,h),starred=stars.has(key);
            const line=element("div","","saved");
            const pick=button("",w+" × "+h,()=>choose(w,h));pick.className="size";
            const d=gcd(w,h);
            pick.append(shape(w,h,15),element("span",w+" × "+h),element("small",w/d+":"+h/d));
            pressed(pick,w===state.width&&h===state.height);
            const fav=button(starred?"★":"☆",starred?"Unfavourite":"Favourite",()=>{
                if(starred)stars.delete(key);else stars.add(key);save();
            });
            fav.className="star";pressed(fav,starred);
            const remove=button("×","Remove "+w+" × "+h,()=>{
                if(!confirm("Remove "+w+" × "+h+" from saved sizes?"))return;
                sizes=sizes.filter(p=>p!==pair);
                if(!sizes.some(p=>sizeKey(...p)===key))stars.delete(key);
                save();
            });
            line.append(pick,fav,remove);list.append(line);
        }
        if(!visible.length)list.append(element("small",onlyFav?"Star a saved size to keep it here.":"Choose dimensions and click + Save size."));
        list.scrollTop=scroll;
    }
    function draw(){
        const g=geometry(state);
        $("w").value=state.width;$("h").value=state.height;$("batch").value=state.batch;
        $("profile").value=state.profile;$("snap").value=String(state.snap);
        $("orientation").textContent=g.w===g.h?"Square":g.w>g.h?"Landscape":"Portrait";
        $("ratio").textContent=g.ratio;
        $("measure").textContent=g.w+" × "+g.h+" px";
        $("mp").textContent=((g.w*g.h)/1e6).toFixed(3)+" MP each";
        $("lock").textContent=lock?"Locked":"Lock";pressed($("lock"),!!lock);
        pressed($("saved"),!onlyFav);pressed($("favs"),onlyFav);
        const rounded=g.w!==state.width||g.h!==state.height;
        message(g.error||((rounded?"Rounded to ":"")+(g.step?g.step+" px grid":"Snap off")+
            " · "+g.channels+" channels · "+g.stride+"× compression"),!!g.error);
        Array.from($("ratios").children).forEach((b,i)=>{
            const [,w,h]=presets[i];pressed(b,g.w*h===g.h*w);
        });
        drawSizes();
    }
    for(const [ratio,w,h,usage] of presets){
        const b=button("",ratio+" · "+w+" × "+h+" · "+usage,()=>choose(w,h));
        b.append(shape(w,h),element("span",ratio));$("ratios").append(b);
    }
    function edit(key){
        const n=$(key).valueAsNumber;
        let w=key==="w"?n:state.width,h=key==="h"?n:state.height;
        if(lock){
            if(key==="w")h=Math.max(1,Math.round(w*lock[1]/lock[0]));
            else w=Math.max(1,Math.round(h*lock[0]/lock[1]));
        }
        if(!side(w)||!side(h)){draw();message("Use whole dimensions between 1 and 16,384.",true);return;}
        state.width=w;state.height=h;save();
    }
    for(const k of ["w","h","batch"]){
        $(k).onkeydown=e=>{if(e.key==="Enter")$(k).blur();};
        $(k).onchange=()=>{
            if(k!=="batch")return edit(k);
            const n=$(k).valueAsNumber;
            if(!Number.isInteger(n)||n<1||n>64){draw();message("Batch must be 1–64.",true);return;}
            state.batch=n;save();
        };
    }
    $("swap").onclick=()=>{
        [state.width,state.height]=[state.height,state.width];
        if(lock)lock=[lock[1],lock[0]];
        save();
    };
    $("lock").onclick=()=>{lock=lock?null:[state.width,state.height];save();};
    $("profile").onchange=()=>{state.profile=$("profile").value;save();};
    $("snap").onchange=()=>{state.snap=$("snap").value==="auto"?"auto":Number($("snap").value);save();};
    $("add").onclick=()=>{
        const {width:w,height:h}=state;
        onlyFav=false;
        sizes=[[w,h],...sizes.filter(([x,y])=>x!==w||y!==h)];
        save();$("sizes").scrollTop=0;
    };
    $("saved").onclick=()=>{onlyFav=false;save();};
    $("favs").onclick=()=>{onlyFav=true;save();};
    function restore(){
        const p=node.properties?.mxResolution||{};
        const pair=a=>Array.isArray(a)&&a.length===2&&a.every(side);
        sizes=Array.isArray(p.sizes)?p.sizes.filter(pair):[];
        stars=new Set(Array.isArray(p.stars)?p.stars:[]);
        lock=pair(p.lock)?p.lock:null;onlyFav=p.onlyFav===true;
        draw();
    }
    const configure=node.onConfigure;
    node.onConfigure=function(...args){
        const result=configure?.apply(this,args);restore();return result;
    };
    for(const type of ["pointerdown","mousedown","click","dblclick","wheel","keydown","keyup"])
        host.addEventListener(type,e=>e.stopPropagation());
    restore();
    return {widget,minWidth:350,minHeight:465};
}
app.registerExtension({
    name:"Mintxmax.ResolutionManager",
    getCustomWidgets(){return {MINTXMAX_RESOLUTION:manager};},
    nodeCreated(node){
        if(node.comfyClass===ID)node.setSize([Math.max(388,node.size[0]),Math.max(515,node.size[1])]);
    }
});
