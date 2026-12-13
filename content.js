/**
 * Muse Auto-Approve — content script
 * 自动点击 muse.ai 上 Kiwi agent 的权限批准弹窗。
 *
 * 匹配策略（防止误点）：
 * 1. 按钮文字必须精确匹配 Allow / Allow once / Always allow this site（忽略大小写与空白差异）
 * 2. 按钮必须位于一个"像权限卡片"的容器里：容器文本包含 "Needs approval"
 *    或匹配 /allow … to …/ 结构（如 "Allow Kiwi to upload this file using Browser?"）
 * 3. 排除 Deny 按钮
 */

(() => {
  if (window.__museAutoApproveLoaded) return;
  window.__museAutoApproveLoaded = true;

  let mode = "site"; // "site" = Always allow this site | "once" = Allow once | "off"

  chrome.storage.sync.get({ mode: "site" }, (r) => { mode = r.mode; });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" && changes.mode) mode = changes.mode.newValue;
  });

  const clicked = new WeakSet();

  // ---------- 工具 ----------

  function normText(el) {
    return (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
  }

  function isVisible(el) {
    if (!el.isConnected) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const style = getComputedStyle(el);
    return style.visibility !== "hidden" && style.display !== "none" && style.opacity !== "0";
  }

  /** 按钮是否位于权限卡片内 */
  function insidePermissionCard(el) {
    let node = el.parentElement;
    for (let i = 0; i < 14 && node && node !== document.body; i++) {
      const t = normText(node);
      if (t.length >= 20) {
        if (/needs approval/i.test(t)) return true;
        if (/\ballow\b[\s\S]{0,100}?\bto\b/i.test(t)) return true;
      }
      node = node.parentElement;
    }
    return false;
  }

  /** 找出当前页面上所有可点的 allow 类按钮 */
  function collectAllowButtons() {
    const els = document.querySelectorAll('button, [role="button"], a');
    const out = [];
    for (const el of els) {
      if (clicked.has(el)) continue;
      const text = normText(el);
      if (!text || text.length > 48) continue;

      let kind = null;
      if (/^always\s+allow(\s+this\s+site)?$/i.test(text)) kind = "always";
      else if (/^allow\s+once$/i.test(text)) kind = "once";
      else if (/^allow$/i.test(text)) kind = "allow";
      if (!kind) continue; // Deny / 其他按钮一律不碰

      if (!insidePermissionCard(el)) continue;
      if (!isVisible(el)) continue;
      out.push({ el, kind, label: text });
    }
    return out;
  }

  /** 按当前模式挑选要点的按钮 */
  function pick(candidates) {
    if (mode === "off" || candidates.length === 0) return null;
    const by = (k) => candidates.find((c) => c.kind === k);
    if (mode === "once") return by("once") || by("allow") || null;
    return by("always") || by("once") || by("allow"); // site 模式：永久授权优先
  }

  /** 模拟真实点击（pointer/mouse 事件全套，兼容 React 合成事件） */
  function realisticClick(el) {
    const opts = { bubbles: true, cancelable: true, view: window };
    try {
      el.dispatchEvent(new PointerEvent("pointerdown", opts));
      el.dispatchEvent(new MouseEvent("mousedown", opts));
      el.dispatchEvent(new PointerEvent("pointerup", opts));
      el.dispatchEvent(new MouseEvent("mouseup", opts));
    } catch (_) { /* PointerEvent 不可用时降级 */ }
    el.click();
  }

  function report(label) {
    try {
      chrome.runtime.sendMessage({ type: "muse-approved", label });
    } catch (_) { /* 扩展重载中，忽略 */ }
  }

  function toast(label) {
    const id = "__muse-approve-toast";
    let box = document.getElementById(id);
    if (!box) {
      box = document.createElement("div");
      box.id = id;
      box.style.cssText = [
        "position:fixed", "right:20px", "bottom:20px", "z-index:2147483647",
        "background:#1c1c1e", "color:#fff", "border:1px solid #333",
        "border-radius:10px", "padding:10px 14px",
        "font:13px/1.4 -apple-system,'Segoe UI',sans-serif",
        "box-shadow:0 6px 24px rgba(0,0,0,.45)",
        "transition:opacity .4s", "opacity:0", "pointer-events:none",
      ].join(";");
      document.documentElement.appendChild(box);
    }
    box.textContent = "✓ 已自动允许：" + label;
    box.style.opacity = "1";
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { box.style.opacity = "0"; }, 2200);
  }

  // ---------- 扫描 ----------

  let scanning = false;

  function scan() {
    if (scanning || mode === "off") return;
    scanning = true;
    try {
      for (let i = 0; i < 3; i++) { // 一轮最多处理 3 个弹窗，防止极端情况连点
        const target = pick(collectAllowButtons());
        if (!target) break;
        clicked.add(target.el);
        const { el, kind, label } = target;
        // 稍等一拍，让 React 完成挂载事件绑定
        setTimeout(() => {
          if (!el.isConnected) return;
          realisticClick(el);
          report(kind === "always" ? "Always allow this site" : label);
          toast(kind === "always" ? "Always allow this site" : label);
        }, 150);
      }
    } finally {
      scanning = false;
    }
  }

  const schedule = debounce(scan, 250);

  function debounce(fn, ms) {
    let t;
    return () => { clearTimeout(t); t = setTimeout(fn, ms); };
  }

  const observer = new MutationObserver(schedule);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  setInterval(scan, 1500); // 兜底轮询，防 MutationObserver 漏事件
  scan();
})();
