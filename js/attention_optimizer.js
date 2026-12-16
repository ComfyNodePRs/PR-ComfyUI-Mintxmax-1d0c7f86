import { palette, font } from "./mx/theme.js";
import { app } from "../../scripts/app.js";

const ID = "MintxmaxAttentionOptimizer";
const display = value => value === "comfy kitchen attention" ? "Comfy Kitchen INT8" : "PyTorch";

app.registerExtension({
    name: "Mintxmax.AttentionOptimizer",
    beforeRegisterNodeDef(Node, data) {
        if (data.name !== ID) return;
        const created = Node.prototype.onNodeCreated;
        const executed = Node.prototype.onExecuted;
        const configured = Node.prototype.onConfigure;
        const status = new WeakMap();

        Node.prototype.onNodeCreated = function (...args) {
            const result = created?.apply(this, args);
            const selector = this.widgets?.find(w => w.name === "attention");
            if (!selector || !this.addDOMWidget) return result;

            const panel = document.createElement("div");
            panel.style.cssText = `display:flex;align-items:center;box-sizing:border-box;gap:8px;width:100%;height:100%;padding:4px 12px;border:1px solid ${palette.line};border-radius:6px;background:${palette.canvas};color:${palette.gold};font:11px/1.4 ${font};pointer-events:auto;overflow:auto`;
            panel.setAttribute("role", "status");
            const badge = document.createElement("strong");
            badge.style.cssText = "font-size:11px;letter-spacing:0;flex:none";
            const note = document.createElement("span");
            note.style.cssText = "min-width:0;overflow-wrap:anywhere";
            note.style.color=palette.label;
            panel.append(badge, note);
            const update = (message) => {
                const requested = message?.mx_requested?.[0];
                const actual = message?.mx_backend?.[0];
                const reason = message?.mx_reason?.[0];
                const current = actual && requested === selector.value;
                badge.textContent = current ? (reason ? "FALLBACK" : "SET") : "MINTXMAX";
                badge.style.color = current && reason ? palette.gold : palette.label;
                note.textContent = current ? display(actual) + (reason ? " · " + reason : " · model configured")
                    : "Requested · " + display(selector.value);
                panel.title = note.textContent;
            };
            status.set(this, update);
            this.addDOMWidget("mx_attention_status", "mx_attention_readout", panel, {
                serialize: false, hideOnZoom: false, getMinHeight: () => 46, getMaxHeight: () => 46
            });
            const callback = selector.callback;
            selector.callback = function (...values) {
                const ret = callback?.apply(this, values);
                update();
                return ret;
            };
            this.setSize([Math.max(this.size[0], 345), Math.max(this.size[1], 120)]);
            update();
            return result;
        };
        Node.prototype.onConfigure = function (...args) {
            const result = configured?.apply(this, args);
            status.get(this)?.();
            return result;
        };
        Node.prototype.onExecuted = function (message, ...rest) {
            const result = executed?.call(this, message, ...rest);
            status.get(this)?.(message);
            return result;
        };
    }
});
