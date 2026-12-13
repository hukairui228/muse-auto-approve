const $ = (s) => document.querySelector(s);

function renderMode(mode) {
  document.querySelectorAll(".opt").forEach((el) => {
    el.classList.toggle("active", el.dataset.mode === mode);
    el.querySelector("input").checked = el.dataset.mode === mode;
  });
}

chrome.storage.sync.get({ mode: "site" }, (r) => renderMode(r.mode));

document.querySelectorAll(".opt input").forEach((input) => {
  input.addEventListener("change", () => {
    chrome.storage.sync.set({ mode: input.value });
    renderMode(input.value);
  });
});

function fmt(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function render(count, log) {
  $("#count").textContent = count;
  const box = $("#log");
  box.innerHTML = "";
  if (!log || log.length === 0) {
    box.innerHTML = '<div class="empty">还没有自动批准记录</div>';
    return;
  }
  for (const item of log.slice(0, 10)) {
    const row = document.createElement("div");
    row.className = "log-item";
    const label = document.createElement("span");
    label.textContent = "✓ " + item.label;
    const t = document.createElement("span");
    t.className = "t";
    t.textContent = fmt(item.t);
    row.append(label, t);
    box.appendChild(row);
  }
}

function load() {
  chrome.storage.local.get({ count: 0, log: [] }, (r) => render(r.count, r.log));
}
load();
chrome.storage.onChanged.addListener((_, area) => { if (area === "local") load(); });

$("#reset").addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "reset" });
});

async function showConnection() {
  const version = chrome.runtime.getManifest().version;
  const status = $('#connection');
  try {
    const [tab] = await chrome.tabs.query({active:true, currentWindow:true});
    const reply = await chrome.tabs.sendMessage(tab.id, {type:'health'}, {frameId:0});
    if (reply?.version !== version) throw new Error('Page needs refresh');
    status.textContent = 'v' + version + ' · 已连接 Muse';
  } catch {
    status.textContent = 'v' + version + ' · 未连接，请打开或刷新 Muse 页面';
  }
}
showConnection();
