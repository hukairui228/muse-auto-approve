let pending = Promise.resolve();

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const reset = message.type === 'reset' && sender.url === chrome.runtime.getURL('popup.html');
  if (!reset && !(sender.tab && message.type === 'muse-approved')) return;
  pending = pending.then(async () => {
    const previous = await chrome.storage.local.get({ count: 0, log: [] });
    const count = reset ? 0 : previous.count + 1;
    const log = reset ? [] : [{ t: Date.now(), label: message.label, url: sender.origin }, ...previous.log].slice(0, 20);
    await chrome.storage.local.set({ count, log });
    await chrome.action.setBadgeBackgroundColor({ color: '#167958' });
    await chrome.action.setBadgeText({ text: count ? String(count) : '' });
    respond(true);
  }).catch(error => { console.error(error); respond(false); });
  return true;
});
