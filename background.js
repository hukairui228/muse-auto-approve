// 统计 + 徽标
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!sender.tab || msg.type !== "muse-approved") return;
  chrome.storage.local.get({ count: 0, log: [] }, (r) => {
    const count = (r.count || 0) + 1;
    const log = [
      { t: Date.now(), label: msg.label, url: (sender.url || "").slice(0, 120) },
      ...(r.log || []),
    ].slice(0, 20);
    chrome.storage.local.set({ count, log });
    chrome.action.setBadgeText({ text: String(count) });
    chrome.action.setBadgeBackgroundColor({ color: "#30d158" });
  });
});
