import { setupCategoryLogo } from "./mx/categoryLogo.js";
import { app } from "../../scripts/app.js";
import { palette as p, metrics as m, ports, font, mxPanel } from "./mx/theme.js";
import { glyph } from "./mx/icons.js";

const styled=new WeakSet(), decorated=new WeakSet();
const titleFont="600 "+m.title+"px "+font;
const labelFont="500 "+m.body+"px "+font;

// Keep native sizes, stroke indicators, resize zones and connection layout.
function header(node){
    let height=30, cachedTitle="", cachedWidth=0, shown="";
    const collapse=node.isPointInCollapse;
    const right=()=>node.title_buttons?.length?0:28;
    if(collapse)node.isPointInCollapse=function(x,y){
        const w=this.renderingSize?.[0]??this.size[0];
        const dx=x-this.pos[0],dy=y-this.pos[1];
        return collapse.call(this,x,y)||(right()>0&&dx>=w-26&&dx<=w-4&&dy>=-height+4&&dy<=-3);
    };
    node.onDrawTitleBar=function(ctx,h,[w],scale,fg){
        height=h;
        ctx.save();
        const active=this.selected && !this.flags?.collapsed;
        if(active){
            const g=ctx.createLinearGradient(0,0,w,0);
            g.addColorStop(0,p.deep);g.addColorStop(1,p.blue);ctx.fillStyle=g;
        }else ctx.fillStyle=fg||p.header;
        ctx.beginPath();ctx.roundRect(0,-h,w,h,this.flags?.collapsed?12:[12,12,0,0]);ctx.fill();
        if(!this.flags?.collapsed){ctx.fillStyle=p.line;ctx.fillRect(0,-1,w,1)}
        ctx.restore();
    };
    node.onDrawTitleBox=function(ctx,h){
        ctx.save();ctx.translate(18,-h/2);
        const r=Math.min(m.icon,h-4)/2;
        ctx.fillStyle=p.canvas;ctx.beginPath();ctx.roundRect(-r,-r,2*r,2*r,m.radius);ctx.fill();
        ctx.translate(-8,-8);ctx.strokeStyle=p.gold;ctx.lineWidth=1.6;
        ctx.lineCap="round";ctx.lineJoin="round";ctx.stroke(glyph(this.comfyClass));
        if(this.boxcolor){ctx.fillStyle=this.boxcolor;ctx.beginPath();ctx.arc(18,17,3,0,Math.PI*2);ctx.fill()}
        ctx.restore();
    };
    node.onDrawTitleText=function(ctx,h,[w]){
        ctx.save();ctx.font=titleFont;ctx.fillStyle=p.white;ctx.textBaseline="middle";ctx.textAlign="left";
        const title=(this.getTitle?.()||this.title||this.comfyClass)+(this.pinned?" 📌":"");
        const available=w-38-(right()||this.title_buttons.reduce((sum,b)=>sum+b.width+6,6));
        if(cachedTitle!==title||cachedWidth!==available){
            cachedTitle=title;cachedWidth=available;shown=title;
            if(ctx.measureText(title).width>available){
                let lo=0,hi=title.length;
                while(lo<hi){
                    const mid=Math.ceil((lo+hi)/2);
                    if(ctx.measureText(title.slice(0,mid)+"…").width<=available)lo=mid;
                    else hi=mid-1;
                }
                shown=title.slice(0,lo)+"…";
            }
        }
        if(available>10)ctx.fillText(shown,36,-h/2);
        if(right()&&collapse){
            ctx.translate(w-16,-h/2);if(this.flags?.collapsed)ctx.rotate(-Math.PI/2);
            ctx.strokeStyle=this.selected?p.white:p.muted;ctx.lineWidth=1.6;ctx.lineCap="round";
            ctx.beginPath();ctx.moveTo(-3,-1.5);ctx.lineTo(0,1.5);ctx.lineTo(3,-1.5);ctx.stroke();
        }
        ctx.restore();
    };
}

function sockets(node){
    // Draw only sockets that LiteGraph itself chose to display.
    for(const slot of [...(node.inputs||[]),...(node.outputs||[])]){
        if(!ports[slot.type]||!slot.draw||decorated.has(slot)||!Object.isExtensible(slot))continue;
        const draw=slot.draw;
        Object.defineProperty(slot,"draw",{configurable:true,writable:true,value:function(ctx,opts){
            ctx.save();ctx.font=labelFont;
            draw.call(this,ctx,opts);
            const b=this.boundingRect,col=ports[this.type];
            if(col && b?.[3]>0 && !opts?.lowQuality && !opts?.highlight && !opts?.fromSlot &&
               !this.hasErrors && (!this.shape||this.shape===7||this.shape===3)){
                const x=b[0]-node.pos[0]+b[3]/2,y=b[1]-node.pos[1]+b[3]/2;
                ctx.beginPath();ctx.arc(x,y,4.25,0,Math.PI*2);
                ctx.fillStyle=this.isConnected?col:p.surface;ctx.fill();
                ctx.lineWidth=1.5;ctx.strokeStyle=col;ctx.stroke();
            }
            ctx.restore();
        }});
        decorated.add(slot);
    }
}

// WidgetLegacy in the Parameters panel writes its measured width to the
// canvas widget. DomWidgets.vue uses widget.width ?? node.width. Keep the
// native auto-width path, including its margins and zoom calculations.
function useNodeWidth(widget){
    if(!widget?.element || widget.options?.mxAutoWidth===false)return;
    const d=Object.getOwnPropertyDescriptor(widget,"width");
    if(d ? !d.configurable || !d.writable : !Object.isExtensible(widget))return;
    Object.defineProperty(widget,"width",{
        configurable:true,enumerable:false,
        get(){return undefined},
        set(_panelWidth){ /* The inspector measures its own canvas separately. */ }
    });
}

function widgets(node){
    for(const w of node.widgets||[]){
        useNodeWidth(w);
        const el=w.element??w.inputEl;
        if(el?.shadowRoot && String(w.type).toUpperCase().startsWith("MINTXMAX"))mxPanel(el.shadowRoot,node.comfyClass);
        if(el?.matches?.("textarea,input")){
            Object.assign(el.style,{font:"400 12px/1.45 "+font,background:p.canvas,color:p.white,
                padding:"8px 12px",border:"1px solid "+p.edge,borderRadius:m.radius+"px",
                boxSizing:"border-box",outlineColor:p.focus,resize:"none"});
        }
        if(!el && typeof w.getOutlineColor==="function" && Object.isExtensible(w) && !decorated.has(w)){
            const colors={background_color:p.canvas,text_color:p.white,secondary_text_color:p.label};
            for(const [k,value] of Object.entries(colors)){
                if(!Object.hasOwn(w,k))Object.defineProperty(w,k,{configurable:true,get:()=>value});
            }
            w.getOutlineColor=()=>p.edge;
            decorated.add(w);
        }
    }
}
function install(node){
    if(typeof node.comfyClass!=="string" || !node.comfyClass.startsWith("Mintxmax") || styled.has(node))return;
    const category=node.constructor?.nodeData?.category;
    if(category && category.split("/")[0]!=="Mintxmax")return;
    styled.add(node);
    // Also cover panels created later by another extension hook or user action.
    const addDOM=node.addDOMWidget;
    if(typeof addDOM==="function")node.addDOMWidget=function(...args){
        const widget=addDOM.apply(this,args);
        useNodeWidth(widget);
        return widget;
    };
    function apply(){
        node.color=p.header;node.bgcolor=p.surface;
        widgets(node);sockets(node);
    }
    header(node);apply();
    const configure=node.onConfigure,connections=node.onConnectionsChange;
    node.onConfigure=function(...args){const result=configure?.apply(this,args);apply();return result};
    node.onConnectionsChange=function(...args){
        const result=connections?.apply(this,args);sockets(node);return result;
    };
    const resize=node.onResize;
    node.onResize=function(size){
        const result=resize?.apply(this,arguments);
        if(!this.flags?.collapsed && size)size[0]=Math.max(m.width,size[0]);
        return result;
    };
    queueMicrotask(apply);
}
app.registerExtension({name:"Mintxmax.DesignSystem",setup:setupCategoryLogo,nodeCreated:install,loadedGraphNode:install});
