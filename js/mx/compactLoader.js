// Natural panel height includes the toolbar, any wrapped controls and visible
// results. ComfyUI supplies the socket rows and native widgets via computeSize.
export function compactLoader(node,root,initial){
    const main=root.querySelector("main");
    let height=initial,frame=null,removed=false;
    function fit(){
        frame=null;
        if(removed||!main.offsetHeight||!node.computeSize||node.flags?.collapsed)return;
        // DOMWidget reserves a 10px margin on each side, including vertically.
        height=Math.ceil(main.offsetHeight)+20;
        const next=Math.ceil(node.computeSize()[1]);
        if(Number.isFinite(next)&&next>0&&Math.abs(node.size[1]-next)>1){
            node.setSize([node.size[0],next]);
            node.setDirtyCanvas?.(true,true);
        }
    }
    function schedule(){
        if(!removed && frame===null)frame=requestAnimationFrame(fit);
    }
    const observer=typeof ResizeObserver==="function"?new ResizeObserver(schedule):null;
    function attach(){
        removed=false;
        observer?.observe(main);
        schedule();
    }
    const added=node.onAdded,remove=node.onRemoved;
    node.onAdded=function(...args){
        const result=added?.apply(this,args);
        attach();
        return result;
    };
    node.onRemoved=function(...args){
        removed=true;
        observer?.disconnect();
        if(frame!==null)cancelAnimationFrame(frame);
        frame=null;
        return remove?.apply(this,args);
    };
    attach();
    return {minimum:()=>height,schedule};
}
