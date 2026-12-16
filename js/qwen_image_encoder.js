import { mxPanel } from "./mx/theme.js";
import { app } from "../../scripts/app.js";

const ID = "MintxmaxQwenImageEncoder";
const roles = ["General","Identity","Pose","Background","Style","Lighting","Composition"];
const regions = ["Full","Left","Right","Top","Bottom","Centre"];
const fresh = () => ({enabled:true,role:"General",note:"",weight:100,region:"Full"});
const initial = () => ({count:4,resolution:1024,positive:"",negative:"",posOn:true,negOn:true,
    guide:false,mix:false,refs:Array.from({length:16},fresh)});
const panels = new WeakMap();

function editor(node, name) {
    let firstLayout=true, state=initial(), tab="References", focus=0, last="", ready=false;
    const host=document.createElement("div"), root=host.attachShadow({mode:"open"});
    host.style.cssText="height:100%;width:100%;min-height:0";
    root.innerHTML=`<style>
      *{box-sizing:border-box}main{height:100%;overflow:auto;background:var(--mx-surface);color:var(--mx-label);
      font:12px/1.45 var(--font);border-radius:9px;padding:8px;scrollbar-width:thin}
      section,nav,label{display:flex;align-items:center;gap:8px}section,nav{margin-bottom:5px}
      label,button,select{cursor:pointer}button,input,select,textarea{font:inherit;color:inherit;
      background:var(--mx-line);border:1px solid var(--mx-line);border-radius:5px;padding:4px;min-width:0}
      button:hover,button.active{color:var(--mx-gold);border-color:var(--mx-gold)}
      input[type=checkbox]{accent-color:var(--mx-gold);margin:2px}input[type=number]{width:58px}
      textarea{width:100%;resize:vertical;min-height:76px}small{color:var(--mx-muted);font-size:11px}
      .grow{flex:1}b{color:var(--mx-gold);font-weight:550}button:disabled{opacity:.45}
      </style><main></main>`;
    const body=root.querySelector("main");
    // Outside the shadow root, ComfyUI sees a div and can paste saved nodes.
    // Keep clipboard events local while preserving native text editing and undo.
    for(const event of ["copy","cut","paste"])
        body.addEventListener(event,e=>e.stopPropagation());
    for(const event of ["pointerdown","mousedown","click","dblclick","wheel","keydown","keyup"])
        host.addEventListener(event,e=>e.stopPropagation());
    function add(parent,tag,text="",cls=""){
        const el=document.createElement(tag);
        el.textContent=text; el.className=cls; parent.append(el); return el;
    }
    function button(parent,label,fn,cls=""){
        const b=add(parent,"button",label,cls); b.type="button"; b.onclick=fn;return b;
    }
    function changed(redraw=true){
        node.graph?.change?.();node.setDirtyCanvas?.(true,true);
        if(redraw) draw();
    }
    function toggle(parent,obj,key,title){
        const label=add(parent,"label"), c=add(label,"input");
        c.type="checkbox";c.checked=obj[key];c.onchange=()=>{obj[key]=c.checked;changed()};
        add(label,"span",title);
    }
    function number(parent,obj,key,max,step,title){
        const n=add(parent,"input");n.type="number";n.title=title;n.min=0;n.max=max;n.step=step;n.value=obj[key];
        n.onchange=()=>{obj[key]=Math.max(0,Math.min(max,Math.round(Number(n.value)/step)*step));changed()};
    }
    function select(parent,obj,key,values){
        const s=add(parent,"select","","grow");
        for(const v of values)add(s,"option",v).value=v;
        s.value=obj[key];s.onchange=()=>{obj[key]=s.value;changed()};
    }
    function area(obj,key,hint,disabled=false){
        const a=add(body,"textarea");a.placeholder=hint;a.disabled=disabled;
        a.value=disabled?"Using connected text":obj[key];
        a.oninput=()=>{obj[key]=a.value;changed(false)};
    }
    const socket=i=>node.inputs?.findIndex(s=>s.name==="image_"+i)??-1;
    function sync(){
        if(!ready)return;
        for(let i=16;i>state.count;i--){
            const k=socket(i);
            if(k<0)continue;
            if(node.inputs[k].link!=null){state.count=i;break}
            node.removeInput(k);
        }
        for(let i=1;i<=state.count;i++)
            if(socket(i)<0)node.addInput("image_"+i,"IMAGE",{shape:7});
        const h=242+20*node.inputs.length;
        node.setSize([Math.max(390,node.size[0]),firstLayout?h:Math.max(h,node.size[1])]);
        firstLayout=false;
        draw();
    }
    function resize(delta){
        const k=socket(state.count);
        if(delta<0 && k>=0 && node.inputs[k].link!=null){
            if(!confirm("Disconnect and remove reference "+state.count+"?"))return;
            node.disconnectInput(k);
        }
        state.count+=delta;sync();changed();
    }
    function status(){
        let active=0;
        return state.refs.slice(0,state.count).map((r,i)=>{
            const k=socket(i+1);
            if(!r.enabled || (state.mix && !r.weight))return "Off";
            if(k<0 || node.inputs[k].link==null)return "Empty";
            const source=node.graph && node.getInputNode?.(k);
            if(source?.mode===4 || source?.mode===2)return "Bypass";
            return "<image"+(++active)+">";
        });
    }
    function draw(){
        const scroll=body.scrollTop, labels=status();
        last=labels.join("|");body.replaceChildren();
        const nav=add(body,"nav");
        for(const t of ["References","Prompts","Setup"])
            button(nav,t,()=>{tab=t;draw()},tab===t?"active":"");
        add(nav,"span","","grow");
        button(nav,"−",()=>resize(-1)).disabled=state.count<=1;
        button(nav,"+ Add",()=>resize(1)).disabled=state.count>=16;
        if(tab==="References"){
            state.refs.slice(0,state.count).forEach((r,i)=>{
                const line=add(body,"section");
                toggle(line,r,"enabled","#"+(i+1));
                add(line,"b",labels[i],"grow");
                select(line,r,"role",roles);
                if(state.mix)number(line,r,"weight",100,1,"Influence %");
                button(line,"Edit",()=>{focus=i;tab="Edit";draw()});
            });
            add(body,"small",(state.guide?"Role tags on":"Roles and notes off")+" · "+
                (state.mix?"Experimental mix (%)":"Native")+" · "+(state.resolution||"Original"));
        }else if(tab==="Prompts"){
            for(const [key,on,title,port] of [["positive","posOn","Positive","prompt"],["negative","negOn","Negative","negative_prompt"]]){
                toggle(body,state,on,title);
                area(state,key,"Write here or connect text. @2 targets slot 2.",node.inputs.some(s=>s.name===port && s.link!=null));
            }
        }else if(tab==="Edit" && focus<state.count){
            const r=state.refs[focus],line=add(body,"section");
            add(line,"b","Slot "+(focus+1));select(line,r,"role",roles);
            toggle(line,state,"guide","Use all role tags");
            area(r,"note","What should Qwen take from this image?");
            if(state.mix){
                const row=add(body,"section");add(row,"span","Output region");select(row,r,"region",regions);
                number(row,r,"weight",100,1,"Influence");add(row,"span","%");
            }
            button(body,"Done",()=>{tab="References";draw()});
        }else{
            const line=add(body,"section");add(line,"b","Reference size");
            number(line,state,"resolution",4096,32,"Target side length");
            add(line,"small","0 keeps source size");
            toggle(body,state,"guide","Append numbered roles and notes to positive");
            toggle(body,state,"mix","Experimental strength and regions");
            add(body,"small","Mix can increase VRAM and runtime. Up to 8 groups. Edit a slot to choose its region. Identity uses text guidance.");
        }
        body.scrollTop=scroll;
    }
    mxPanel(root,"qwen_image_encoder");
    const widget=node.addDOMWidget(name,"MINTXMAX_QWEN",host,{
        socketless:true,serialize:true,hideOnZoom:false,getMinHeight:()=>205,
        getValue:()=>JSON.stringify(state),
        setValue(raw){
            if(!raw)return;
            const saved=typeof raw==="string"?JSON.parse(raw):raw;
            state={...initial(),...saved,refs:Array.from({length:16},(_,i)=>({...fresh(),...saved.refs?.[i]}))};
            if(!Number.isInteger(state.count)||state.count<1||state.count>16)state.count=4;
            queueMicrotask(sync);
        }
    });
    panels.set(node,()=>{
        ready=true;sync();
        const configure=node.onConfigure;
        node.onConfigure=function(...args){const out=configure?.apply(this,args);queueMicrotask(sync);return out};
        const previous=node.onConnectionsChange;
        node.onConnectionsChange=function(...args){const out=previous?.apply(this,args);queueMicrotask(draw);return out};
        const timer=setInterval(()=>{if(node.graph && status().join("|")!==last)draw()},750);
        const removed=node.onRemoved;
        node.onRemoved=function(...args){clearInterval(timer);return removed?.apply(this,args)};
    });
    return {widget,minWidth:390,minHeight:205};
}
app.registerExtension({
    name:"Mintxmax.QwenImageEncoder",
    getCustomWidgets(){return {MINTXMAX_QWEN:editor}},
    nodeCreated(node){if(node.comfyClass===ID)panels.get(node)?.()}
});
