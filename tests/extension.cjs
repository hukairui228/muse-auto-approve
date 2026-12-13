const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(process.argv[2] || '.');
const group = fs.readFileSync('tests/fixtures/group.html','utf8');

(async () => {
  const ctx = await chromium.launchPersistentContext('', {
    channel: 'chromium', executablePath: process.env.CHROME_BIN, headless:true,
    args: ['--disable-extensions-except='+root,'--load-extension='+root]
  });
  try {
    const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker',{timeout:5000});
    const page = ctx.pages()[0];
    const single = fs.readFileSync('tests/fixtures/single.html','utf8');
    const rowsOnly = group.replaceAll(/<button[^>]*><span>Allow all (once|always)<\/span><\/button>/g, '');
    let body = rowsOnly;
    await ctx.route('**/*', r => r.fulfill({contentType:'text/html', body:'<!doctype html><meta charset="utf-8"><main>'+body+'</main>'}));
    await page.addInitScript(() => {
      window.hits = [];
      document.addEventListener('click', e => {
        const row = e.target.closest('[aria-controls]');
        hits.push([row?.getAttribute('aria-controls'),e.target.innerText]);
        if (row && !window.keep) row.remove();
      });
    });
    const load = async () => page.goto('https://muse.ai/');
    const hits = () => page.evaluate(() => hits);
    const mode = value => sw.evaluate(mode => chrome.storage.sync.set({mode}),value);
    await load();
    await page.waitForTimeout(2500);
    console.log('Real MV3 grouped clicks:',await hits());
    assert.deepEqual(await hits(), ['_r_s3_', '_r_s7_', '_r_sb_', '_r_sf_'].map(id=>[id,'Allow once']));
    await mode('off');
    body = rowsOnly.replaceAll('Allow once','仅本次允许').replaceAll('Deny','拒绝').replace('Kiwi needs approval to continue.', '需要你的审批');
    await load();
    await page.evaluate(()=>window.keep=true);
    await page.waitForTimeout(700);
    assert.equal((await hits()).length, 0);
    await mode('once');
    await page.waitForFunction(()=>hits.length>=4,null,{timeout:4500});
    await page.waitForTimeout(900);
    assert.deepEqual((await hits()).map(x=>x[1]),Array(4).fill('仅本次允许'));
    await mode('site');
    body = group;
    await load();
    await page.waitForFunction(()=>hits.length === 1);
    await page.evaluate(()=>document.querySelector('[aria-controls]').remove());
    await page.waitForTimeout(500);
    assert.deepEqual((await hits()).map(x=>x[1]),['Allow all always']);
    await page.evaluate(html => document.querySelector('main').innerHTML = html, single);
    await page.waitForTimeout(1650);
    assert.deepEqual((await hits()).map(x=>x[1]),['Allow all always','Always allow uploads to this site']);
    await mode('once');
    await load();
    await page.waitForTimeout(1100);
    assert.deepEqual((await hits()).map(x=>x[1]),['Allow all once']);
    await mode('site');
    body = single;
    await load();
    await page.waitForTimeout(850);
    assert.deepEqual((await hits()).map(x=>x[1]),['Always allow uploads to this site']);
    assert.equal(await sw.evaluate(async()=> (await chrome.storage.local.get('count')).count),12);
    body = '<div></div>';
    await load();
    for (let i = 0; i < 12; i++) {
      const html = group.replaceAll('sample', 'test'+i).replaceAll('Allow all always','始终全部允许');
      await page.evaluate(html => document.querySelector('main').innerHTML = html, html);
      await page.waitForFunction(n=>hits.length >= n, i+1, {timeout:5000});
      await page.evaluate(()=>{const el=document.querySelector('main');el.innerHTML=el.innerHTML});
    }
    await page.waitForTimeout(2000);
    assert.deepEqual((await hits()).map(x=>x[1]), Array(12).fill('始终全部允许'));
    console.log('PASS 12 consecutive Chinese batches with remounts');
    console.log('PASS MV3 injection, mode sync, group removal, persistent rows, upload prompt and counter');
  } finally { await ctx.close(); }
})();
