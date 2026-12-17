// Pure event accounting. Timings below the run level use browser receipt times.
export const cost=(seconds,rate)=>seconds*rate/3600;
export const clock=s=>{
    if(!Number.isFinite(s))return "—";
    const ticks=Math.round(Math.max(0,s)*10);
    return String(Math.floor(ticks/600)).padStart(2,"0")+":"+
        String(Math.floor(ticks/10)%60).padStart(2,"0")+"."+ticks%10;
};
export function stage(type){
    if(/sampler|samplecustom/i.test(type))return "Sampling";
    if(/vaedecode/i.test(type))return "VAE decode";
    if(/textencode|qwenimageencoder|cliptextencode/i.test(type)&&!/load/i.test(type))return "Text encoding";
    if(/checkpointloader|unetloader|cliploader|vaeloader|load(diffusionmodel|vae|textencoder)|loraloader|loramanager/i.test(type))return "Loading";
    return "Other";
}
export function begin(data,now,types){
    return {id:data.prompt_id,stamp:data.timestamp,start:now,types,plan:[],cached:new Set(),
        nodes:new Map(),peak:null,images:0,current:null};
}
export function step(run,id,now,value=0,max=1,finished=false){
    if(id==null)return;
    id=String(id);
    if(run.cached.has(id))return;
    let row=run.nodes.get(id);
    if(row?.end!=null)return;
    if(!row&&finished)return;
    if(!row){
        row={id,start:now,end:null,value:0,max:1};
        run.nodes.set(id,row);
    }
    if(max>0&&value>=0&&max>=row.max){
        row.max=max;row.value=Math.max(row.value,Math.min(value,max));
    }
    if(finished){row.end=now;row.value=row.max}
    else run.current=id;
}
export function progress(run){
    const keys=run.plan.filter(k=>!run.cached.has(k));
    if(!keys.length)return null;
    let done=0;
    for(const key of keys){
        const n=run.nodes.get(key);
        if(n)done+=n.end!=null?1:n.value/n.max;
    }
    return Math.min(.99,done/keys.length);
}
export function finish(run,now,data,state){
    const measured=(data.timestamp-run.stamp)/1000;
    const seconds=Number.isFinite(measured)&&measured>=0?measured:Math.max(0,(now-run.start)/1000);
    const rows=Array.from(run.nodes.values(),n=>{
        const type=run.types[n.id]||"Node";
        const duration=Math.max(0,((n.end??now)-n.start)/1000);
        return {id:n.id,type,stage:stage(type),seconds:duration,
            ips:stage(type)==="Sampling"&&n.max>1&&duration>0?n.value/duration:null};
    }).sort((a,b)=>b.seconds-a.seconds);
    const stages={};
    for(const r of rows)stages[r.stage]=(stages[r.stage]||0)+r.seconds;
    return {at:new Date().toISOString(),state,seconds,images:run.images,peak:run.peak,
        cached:run.cached.size,rows,stages};
}
