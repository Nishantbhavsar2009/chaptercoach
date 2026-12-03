// Silent draft demo of the LIVE site following SUBMISSION_PACKAGE.md's shot list. Usage: node video.mjs <BASE> <PROFILE> <VIDDIR>
import { chromium } from 'playwright';
import fs from 'node:fs';
const [BASE, PROFILE, VID] = process.argv.slice(2);
const VP = { width: 1280, height: 720 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- pre-warm: load both models into the browser cache (not recorded) ----
{
  const ctx = await chromium.launchPersistentContext(PROFILE, { viewport: VP });
  const p = ctx.pages()[0];
  await p.goto(BASE); await p.waitForSelector('#quickstart');
  await p.getByRole('tab', { name: /lab/i }).click();
  const t = Date.now();
  await p.getByRole('button', { name: 'Compare both checkers' }).click();
  await p.waitForSelector('text=New: MiniLM + NLI', { timeout: 600000 });
  console.log('prewarm check', Date.now() - t, 'ms');
  await p.evaluate(() => localStorage.clear());
  await ctx.close();
}

fs.rmSync(VID, { recursive: true, force: true });
const ctx = await chromium.launchPersistentContext(PROFILE, { viewport: VP, recordVideo: { dir: VID, size: VP } });
const tVideo = Date.now();
const page = ctx.pages()[0];
page.on('dialog', (d) => d.accept());
await ctx.addInitScript(() => {
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div');
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'position:fixed;left:-40px;top:-40px;width:22px;height:22px;border-radius:50%;background:rgba(59,91,219,.35);border:2px solid #3b5bdb;z-index:99999;pointer-events:none;transform:translate(-50%,-50%);transition:transform .12s';
    document.body.append(c);
    addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', () => { c.style.transform = 'translate(-50%,-50%) scale(.7)'; }, true);
    addEventListener('mouseup', () => { c.style.transform = 'translate(-50%,-50%)'; }, true);
  });
});
await page.goto(BASE); await page.waitForSelector('#quickstart');
await page.mouse.move(640, 600);
const t0 = Date.now();
const marks = [];
const now = () => (Date.now() - t0) / 1000;
const mark = (id) => { marks.push({ id, t: now() }); console.log(now().toFixed(1), id); };
const until = async (s) => { const ms = s * 1000 - (Date.now() - t0); if (ms > 0) await sleep(ms); };
async function moveTo(loc) {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 18 });
  await sleep(350);
}
async function click(loc) { await moveTo(loc); await loc.click(); await sleep(400); }
async function smoothScrollTo(y, ms = 1200) {
  await page.evaluate(async ([y, ms]) => {
    const y0 = scrollY, t = performance.now();
    await new Promise((res) => { const step = (n) => { const k = Math.min(1, (n - t) / ms); scrollTo(0, y0 + (y - y0) * (0.5 - Math.cos(Math.PI * k) / 2)); k < 1 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); });
  }, [y, ms]);
}
async function typeSlow(sel, text) { await page.click(sel); await page.keyboard.type(text, { delay: 38 }); }
const yOf = (sel) => page.evaluate((s) => document.querySelector(s).getBoundingClientRect().top + scrollY, sel);

// 0:00 intro — home / quick start
mark('intro');
await sleep(2500);
await moveTo(page.locator('#quickstart'));
await sleep(3000);
await smoothScrollTo(420, 1800); await sleep(2500);
await smoothScrollTo(0, 1200);
await page.selectOption('#count', '6').catch(() => {}); // fewer cards so the whole session fits the video
await until(15);

// 0:15 Motion explanation entry + model status panel
mark('motion');
await click(page.getByRole('button', { name: /Try a Motion explanation/ }));
await page.waitForSelector('#resp');
await sleep(2500);
const mp = page.locator('#models-panel');
if (await mp.count()) { await mp.scrollIntoViewIfNeeded(); await moveTo(mp.locator('h2')); await sleep(4500); }
await smoothScrollTo(0, 1000);
await until(30);

// 0:30 torque answer -> needs checking -> source -> revise -> correct -> rating
mark('torque');
await typeSlow('#resp', 'The acceleration of an object depends on the net torque acting on it and on its mass.');
await click(page.getByRole('button', { name: 'Check answer' }));
await page.waitForSelector('.fb', { timeout: 120000 });
await moveTo(page.locator('.fb'));
await sleep(3500);
await moveTo(page.locator('#srcmark'));
await sleep(3000);
await click(page.getByRole('button', { name: 'Revise explanation' }));
await page.fill('#resp', '');
await typeSlow('#resp', 'The acceleration of an object depends on the net force acting on it and on its mass.');
await click(page.getByRole('button', { name: 'Check answer' }));
await page.waitForSelector('.fb', { timeout: 120000 });
await moveTo(page.locator('.fb'));
await sleep(2500);
await click(page.locator('#next'));
await until(60);

// 1:00 rest of the session -> next-review intervals
mark('schedule');
for (let i = 0; i < 12; i++) {
  if (!(await page.locator('#qtop').count())) break;
  const info = await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('chaptercoach.v1'));
    const ch = d.chapters.find((c) => c.id === d.activeChapter);
    const shown = document.querySelector('.prompt')?.textContent ?? '';
    const q = ch.questions.find((x) => shown.startsWith(x.prompt.split('_____')[0].trim().slice(0, 40)));
    return q ? { type: q.type, answerIndex: q.answerIndex, answer: q.answer } : null;
  });
  if (info?.type === 'mcq') await click(page.locator('button.opt').nth(info.answerIndex));
  else { await page.fill('#resp', info?.answer ?? ''); await click(page.getByRole('button', { name: 'Check answer' })); }
  await page.waitForSelector('#next', { timeout: 120000 });
  await sleep(700);
  await click(page.locator('#next'));
}
await page.waitForSelector('text=Session complete', { timeout: 60000 });
await page.evaluate(() => scrollTo(0, 0));
await moveTo(page.locator('.qlist li').first());
await sleep(1500);
await until(85);

// 1:25 current evidence panel (Trust)
mark('trust');
await click(page.getByRole('tab', { name: /Trust/ }));
await sleep(1000);
await moveTo(page.locator('#panel h2').first());
await until(100);
await smoothScrollTo(Math.max(0, (await yOf('#panel .card')) - 10), 900);
await until(120);

// 2:00 frozen-set evidence and a limitation
mark('frozen');
const hist = await page.evaluate(() => [...document.querySelectorAll('#panel h2')].find((h) => /Historical: NLI/.test(h.textContent)).getBoundingClientRect().top + scrollY);
await smoothScrollTo(hist - 20, 1500);
await sleep(2500);
await moveTo(page.locator('#panel table').first());
await until(145);

// 2:25 on-device boundary: model status + self-check fallback
mark('device');
await click(page.getByRole('tab', { name: /Chapter/ }));
const how = await page.evaluate(() => document.getElementById('how-h').getBoundingClientRect().top + scrollY);
await smoothScrollTo(how - 20, 1200);
await sleep(3000);
const mp2 = page.locator('#models-panel');
if (await mp2.count()) { await mp2.scrollIntoViewIfNeeded(); await sleep(3500); }
await until(165);

// 2:45 URL + disclosure (footer)
mark('outro');
await smoothScrollTo(await page.evaluate(() => document.body.scrollHeight), 1500);
await moveTo(page.locator('footer'));
await until(176);
mark('end');
await ctx.close();
const webm = fs.readdirSync(VID).find((f) => f.endsWith('.webm'));
fs.writeFileSync(`${VID}/marks.json`, JSON.stringify({ offset: (t0 - tVideo) / 1000, marks, webm }, null, 1));
console.log('offset', (t0 - tVideo) / 1000, webm);
