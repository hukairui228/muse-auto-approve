(() => {
  if (window.__museAutoApproveLoaded) return;
  window.__museAutoApproveLoaded = true;

  const buttons = 'button,[role="button"],a';
  const permissions = new Map([
    ['site', /^(?:always allow(?: this site)?|始终允许|总是允许|永久允许|始终允许(?:此|该|本)(?:网站|站点))$/i],
    ['once', /^(?:allow once|仅本次允许|本次允许|仅允许这一次|仅允许一次|允许一次|仅此次允许|此次允许)$/i],
    ['allow', /^(?:allow|允许)$/i]
  ]);
  const prompt = /\bneeds approval\b|\ballow .+? to .+|需要(?:你的|您的)?(?:批准|审批|授权|许可)|请求(?:批准|审批|授权)|是否允许.{1,100}[？?]/i;
  const handled = new WeakMap();
  const recent = new Map();
  let mode = 'off', pending, observer, scanTimer, interval, island, hideTimer;

  function text(node) {
    return (node.innerText || node.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').replace(/(?<=[\u3400-\u9fff]) +(?=[\u3400-\u9fff])/g, '');
  }

  function visible(node) {
    return node.isConnected && !node.closest('[hidden],[inert],[aria-hidden="true"]') &&
      node.getClientRects().length && node.checkVisibility({opacityProperty: true, visibilityProperty: true});
  }

  // A resolved option can disappear before the card unmounts.
  function requestText(card) {
    const copy = card.cloneNode(true);
    copy.querySelectorAll(buttons + ',script,style,[hidden],[aria-hidden="true"]').forEach(node => node.remove());
    return copy.textContent.replace(/\s+/g, '');
  }

  function candidates() {
    const groups = new Map();
    for (const node of document.querySelectorAll(buttons)) {
      if (node.isContentEditable || !visible(node)) continue;
      const label = text(node);
      const kind = [...permissions].find(([, pattern]) => pattern.test(label))?.[0];
      if (!kind) continue;
      let card = node.parentElement;
      for (let depth = 0; card && card !== document.body && depth < 14; depth++, card = card.parentElement) {
        if (card.matches('main,[role="main"],#root,#__next')) break;
        const message = text(card);
        if (message.length > 1600) break;
        if (prompt.test(message)) {
          if (!groups.has(card)) groups.set(card, {message, options: []});
          groups.get(card).options.push({node, label, kind});
          break;
        }
        if (card.matches('dialog,[role="dialog"],main,article,form')) break;
      }
    }
    const now = Date.now();
    for (const [key, time] of recent) if (now - time > 4000) recent.delete(key);
    const result = [];
    for (const [card, {message, options}] of groups) {
      const key = requestText(card);
      if (!key || handled.get(card) === key || recent.has(key)) continue;
      if ([...groups.keys()].some(other => other !== card && card.contains(other))) continue;
      const order = mode === 'site' ? ['site', 'once', 'allow'] : ['once', 'allow'];
      const selected = order.map(kind => options.find(option => option.kind === kind)).find(Boolean);
      if (!selected || options.filter(option => option.kind === selected.kind).length !== 1) continue;
      if (selected.node.closest(':disabled,[aria-disabled="true"]') || getComputedStyle(selected.node).pointerEvents === 'none') continue;
      result.push({...selected, card, message, key});
    }
    return result;
  }

  function notify(label) {
    if (!island?.isConnected) {
      island = document.createElement('div');
      island.style.cssText = 'all:initial;position:fixed;z-index:2147483647;bottom:24px;right:20px;pointer-events:none';
      island.attachShadow({mode: 'open'}).innerHTML = `<style>
        div{display:flex;align-items:center;gap:10px;background:#070708;color:white;border-radius:40px;padding:10px 16px 10px 10px;box-shadow:0 8px 24px #0003,inset 0 0 0 1px #ffffff20;font:500 13px/1.45 system-ui;max-width:calc(100vw - 68px);transform-origin:80% 100%;animation:enter .26s both}
        svg{background:#242526;border-radius:50%;padding:6px;flex:none}path{stroke-dasharray:22;animation:draw .21s .08s ease-out both}span{color:#bbb;font-size:12px}
        .hide{animation:exit .21s ease-out both}
        @keyframes enter{from{opacity:0;transform:translateY(7px) scale(.9)}72%{opacity:1;transform:scale(1.013)}to{transform:none}}
        @keyframes draw{from{stroke-dashoffset:22}to{stroke-dashoffset:0}}
        @keyframes exit{to{opacity:0;transform:translateY(4px) scale(.97)}}
        @media(prefers-reduced-motion:reduce){div,path,.hide{animation:none}.hide{display:none}}
      </style><div role="status"><svg width="16" height="16" viewBox="0 0 16 16"><path d="M2 8l4 4 8-8" fill="none" stroke="#a3f2c4" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>已自动点击<span></span></div>`;
      document.documentElement.append(island);
    }
    const pill = island.shadowRoot.querySelector('div');
    pill.classList.remove('hide');
    pill.querySelector('span').textContent = label;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => pill.classList.add('hide'), 2200);
  }

  function schedule() {
    if (scanTimer || pending || mode === 'off') return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      if (!chrome.runtime?.id) return configure('off');
      const target = candidates()[0];
      if (!target) return;
      pending = setTimeout(() => {
        pending = null;
        if (!chrome.runtime?.id || mode === 'off') return;
        const match = candidates().find(item => item.node === target.node && item.card === target.card && item.key === target.key && item.message === target.message && item.label === target.label);
        if (match) {
          handled.set(match.card, match.key);
          recent.set(match.key, Date.now());
          match.node.click();
          chrome.runtime.sendMessage({type: 'muse-approved', label: match.label}).catch(() => {});
          notify(match.label);
        }
        schedule();
      }, 150);
    }, 180);
  }

  function configure(value) {
    mode = ['site', 'once'].includes(value) ? value : 'off';
    observer?.disconnect();
    clearInterval(interval);
    clearTimeout(pending);
    clearTimeout(scanTimer);
    pending = scanTimer = null;
    if (mode === 'off') return;
    observer = new MutationObserver(schedule);
    observer.observe(document, {subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ['disabled', 'aria-disabled', 'aria-label', 'hidden', 'aria-hidden', 'inert']});
    interval = setInterval(schedule, 2500);
    schedule();
  }

  let changed = false;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes.mode) {
      changed = true;
      configure(changes.mode.newValue);
    }
  });
  chrome.storage.sync.get({mode: 'site'}).then(settings => {
    if (!changed) configure(settings.mode);
  }).catch(() => configure('off'));
})();
