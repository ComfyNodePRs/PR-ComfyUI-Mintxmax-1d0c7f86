import { app } from "../../scripts/app.js";
import { mxPanel } from "./mx/theme.js";

app.registerExtension({
    name:"Mintxmax.AutoLabelRestore",
    nodeCreated(node){
        if(node.comfyClass!=="MintxmaxAutoLabelRestore")return;
        const host=document.createElement("div");
        host.style.cssText="width:100%;height:100%;pointer-events:auto";
        const root=host.attachShadow({mode:"open"});
        root.innerHTML=`<style>
            main{height:100%;overflow:auto}
            output{display:block;margin-top:6px;white-space:pre-wrap;overflow-wrap:anywhere}
            .warn{color:var(--mx-gold)}
        </style><main><b>Automatic placement</b>
        <output role="status">Connect the photo, product and artwork, then queue once.</output></main>`;
        mxPanel(root,"auto_label");
        const status=root.querySelector("output"), title=root.querySelector("b");
        node.addDOMWidget("report","MINTXMAX_AUTO_STATUS",host,{
            serialize:false,hideOnZoom:false,getMinHeight:()=>84
        });
        const previous=node.onExecuted;
        node.onExecuted=function(message){
            const result=previous?.apply(this,arguments);
            const report=message?.mx_auto?.join("\n");
            if(report){
                const warning=report.includes("Warning");
                title.textContent=warning?"Check result":"Artwork applied";
                status.classList.toggle("warn",warning);
                status.textContent=report;
            }
            return result;
        };
        node.setSize([Math.max(370,node.size[0]),Math.max(205,node.size[1])]);
    }
});
