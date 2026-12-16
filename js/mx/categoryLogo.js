// ComfyUI frontend 1.59.6. Keep category artwork separate from canvas icons.
const asset = new URL("../assets/branding/mintxmax-logo.png", import.meta.url).href;
const owner = Symbol.for("Mintxmax.categoryLogo");
const tab = '[data-testid="node-library-tab-button"]';
const menu = ".litegraph.litecontextmenu";
const entry = '.litemenu-entry.has_submenu[role="menuitem"]';
const folder = '[role="treeitem"][aria-expanded]:not([draggable="true"])';
const mark = "data-mx-category-logo";

function rules() {
    // Only match the category label. Leave the native expansion slot intact.
    return `
    [role="tree"] button[role="treeitem"]:is(
        [data-testid="category-Mintxmax"],
        [data-testid="category-custom/Mintxmax"]
    ) > span.truncate::before,
    ${menu} ${entry}[${mark}]::before {
        content:"";
        display:inline-block;
        width:16px;
        height:16px;
        margin-inline-end:7px;
        vertical-align:middle;
        pointer-events:none;
        background:transparent url("${asset}") center / contain no-repeat;
    }
    .node-lib-tree-explorer [data-tree-node-type="folder"][aria-label="Mintxmax"] .tree-explorer-node-icon,
    .side-bar-panel ${folder} > i[${mark}] {
        display:inline-block;
        width:16px;
        height:16px;
        flex:none;
        mask:none !important;
        -webkit-mask:none !important;
        background:transparent url("${asset}") center / contain no-repeat !important;
        pointer-events:none;
    }
    .node-lib-tree-explorer [data-tree-node-type="folder"][aria-label="Mintxmax"] .tree-explorer-node-icon::before {
        content:none;
    }
    .side-bar-panel ${folder} > i[${mark}] + span {margin-inline-start:-5px}
    `;
}

function watchMenus() {
    // LiteGraph appends completed menus as direct children, with an object
    // on entry.value. A category path ends in a slash, unlike a node ID.
    const menus = new MutationObserver(records => {
        for (const record of records) for (const el of record.addedNodes) {
            if (!el.matches?.(menu)) continue;
            for (const item of el.querySelectorAll(entry)) {
                if (item.value?.value === "Mintxmax/" && item.textContent.trim() === "Mintxmax")
                    item.setAttribute(mark, "");
            }
        }
    });
    function attach() {
        menus.disconnect();
        menus.observe(document.fullscreenElement || document.body, {childList:true});
    }
    attach();
    document.addEventListener("fullscreenchange", attach);
    return () => {
        menus.disconnect();
        document.removeEventListener("fullscreenchange", attach);
    };
}

function watchLibrary() {
    // The virtualized library exposes no category key. Only inspect folders
    // inside the active Nodes tab. Recheck recycled labels on text changes.
    const button = document.querySelector(tab);
    if (!button) return () => {};
    const marked = new Set();
    function update(row) {
        const icon = row.querySelector(':scope > i[class~="icon-[lucide--folder]"]');
        if (!icon || icon.nextElementSibling?.tagName !== "SPAN") return;
        if (icon.nextElementSibling.textContent.trim() !== "Mintxmax") return;
        icon.setAttribute(mark, "");
        marked.add(icon);
    }
    function clear() {
        for (const icon of marked) icon.removeAttribute(mark);
        marked.clear();
    }
    const rows = new MutationObserver(records => {
        const changed = new Set();
        for (const icon of marked) {
            if (!icon.isConnected || !icon.parentElement?.matches(folder) ||
                icon.nextElementSibling?.textContent.trim() !== "Mintxmax") {
                icon.removeAttribute(mark);
                marked.delete(icon);
            }
        }
        for (const record of records) {
            const el = record.target.nodeType === 1 ? record.target : record.target.parentElement;
            const row = el?.closest(folder);
            if (row) changed.add(row);
            for (const node of record.addedNodes) {
                if (node.nodeType !== 1) continue;
                if (node.matches(folder)) changed.add(node);
                else node.querySelectorAll(folder).forEach(r => changed.add(r));
            }
        }
        for (const row of changed) if (row.isConnected) update(row);
    });
    function sync() {
        rows.disconnect();
        clear();
        if (!button.classList.contains("side-bar-button-selected")) return;
        const panel = document.querySelector(".side-bar-panel");
        if (!panel) return;
        panel.querySelectorAll(folder).forEach(update);
        rows.observe(panel,{childList:true,subtree:true,characterData:true});
    }
    const selected = new MutationObserver(sync);
    selected.observe(button,{attributes:true,attributeFilter:["class"]});
    sync();
    return () => {selected.disconnect();rows.disconnect();clear()};
}

export function setupCategoryLogo() {
    window[owner]?.();
    const image = new Image();
    const style = document.createElement("style");
    const cleanups = [];
    function dispose() {
        image.onload = image.onerror = null;
        for (const stop of cleanups.splice(0)) stop();
        style.remove();
        window.removeEventListener("pagehide", hide);
        if (window[owner] === dispose) delete window[owner];
    }
    function hide(event) {if (!event.persisted) dispose()}
    window[owner] = dispose;
    window.addEventListener("pagehide", hide);
    image.onerror = dispose;
    image.onload = () => {
        if (!image.naturalWidth || !image.naturalHeight) return dispose();
        style.textContent = rules();
        document.head.append(style);
        if (typeof MutationObserver === "function") {
            cleanups.push(watchMenus(),watchLibrary());
        }
    };
    image.src = asset;
}
