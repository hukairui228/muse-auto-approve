const {chromium} = require('playwright');
const assert = require('node:assert/strict');

async function run(browser, name, html, expected, mode = 'site', change) {
  const page = await browser.newPage({reducedMotion: 'reduce'});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setContent('<main><section>' + html + '</section></main>');
  await page.evaluate(mode => {
    window.clicks = [];
    window.messages = [];
    document.onclick = e => clicks.push(e.target.innerText);
    window.chrome.storage = {
      sync: {get: async () => ({mode})},
      onChanged: {addListener: cb => window.switchMode = value => cb({mode:{newValue:value}}, 'sync')}
    };
    window.chrome.runtime = {id:'test', sendMessage: async m => messages.push(m.label)};
  }, mode);
  await page.addScriptTag({path:'content.js'});
  await page.addScriptTag({path:'content.js'});
  if (change) {
    await page.waitForTimeout(220);
    await page.evaluate(change);
  }
  await page.waitForTimeout(950);
  assert.deepEqual(errors, [], name);
  assert.deepEqual(await page.evaluate(() => clicks), expected, name);
  assert.deepEqual(await page.evaluate(() => messages), expected, name);
  if (expected.length) assert.equal(await page.locator('[role=status]').evaluate(el => getComputedStyle(el).animationName), 'none');
  await page.close();
  console.log('PASS', name);
}

const zh = '需要您的审批<button>仅本次允许</button><button>始终允许</button>';
const en = 'Allow Kiwi to upload this file?<button>Allow once</button><button>Always allow this site</button>';
const cases = [
  ['zh', zh, ['始终允许']],
  ['once', zh, ['仅本次允许'], 'once'],
  ['en', en, ['Always allow this site']],
  ['pause', zh, [], 'site', () => switchMode('off')],
  ['disabled', zh, [], 'site', () => document.querySelector('button:last-child').disabled = true],
  ['hidden', '<div hidden>'+zh+'</div>', []],
  ['no prompt', '<button>允许</button>', []],
  ['unrelated', '需要审批<div role="dialog"><button>允许</button></div>', []],
  ['ambiguous', '需要审批<button>允许</button><button>允许</button>', []],
  ['site only', '需要授权<button>永久允许</button>', [], 'once'],
  ['rerender', zh, ['始终允许'], 'site', () => setTimeout(() => {
    const el = document.querySelector('section');
    el.replaceWith(el.cloneNode(true));
  }, 300)],
  ['changed options', zh, ['始终允许'], 'site', () => {
    document.onclick = e => { clicks.push(e.target.innerText); e.target.remove(); };
  }]
];

(async () => {
  const browser = await chromium.launch({channel:'chrome', headless:true});
  try {
    for (let i = 0; i < cases.length; i += 6)
      await Promise.all(cases.slice(i,i+6).map(args => run(browser, ...args)));
  } finally { await browser.close(); }
})();
