// Captures raw gallery frames. Usage: node gallery.mjs <BASE_URL> <OUTDIR> <PROFILE_DIR>
import { chromium } from 'playwright';
import fs from 'node:fs';
const [BASE, OUT, PROFILE] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function answerCurrentCorrectly(page) {
  // Reads the generated question from localStorage and clicks its correct option (or types its answer).
  const info = await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('chaptercoach.v1'));
    const ch = d.chapters.find((c) => c.id === d.activeChapter);
    const shown = document.querySelector('.prompt')?.textContent ?? '';
    const q = ch.questions.find((x) => shown.startsWith(x.prompt.split('_____')[0].trim().slice(0, 40)));
    return q ? { type: q.type, answerIndex: q.answerIndex, answer: q.answer } : null;
  });
  if (info?.type === 'mcq') await page.locator('button.opt').nth(info.answerIndex).click();
  else { await page.fill('#resp', info?.answer ?? 'light energy'); await page.getByRole('button', { name: 'Check answer' }).click(); }
  await page.waitForSelector('blockquote.src', { timeout: 300000 });
  return info;
}

async function labClip(page) {
  const y = await page.evaluate(() => document.querySelector('#panel h2').getBoundingClientRect().top + scrollY);
  const h = await page.evaluate(() => document.body.scrollHeight);
  return { x: 0, y: Math.min(y - 24, h - 720), width: 1280, height: 720 };
}
const ctx = await chromium.launchPersistentContext(PROFILE, { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.25, colorScheme: 'light' });
const page = ctx.pages()[0] ?? await ctx.newPage();
page.on('dialog', (d) => d.accept());
await page.goto(BASE); await page.evaluate(() => localStorage.clear()); await page.reload();
await page.waitForSelector('#quickstart');
await page.screenshot({ path: `${OUT}/home.png` });

// 1. grounded question with highlighted source
await page.click('#quickstart'); await page.waitForSelector('#qtop');
await page.screenshot({ path: `${OUT}/question.png` });
// skip to an MCQ with a highlighted source
const info = await answerCurrentCorrectly(page);
log('q1', JSON.stringify(info));
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: `${OUT}/answered.png` });

// 2/3. lab: paraphrase accepted, contradiction caught (models download on first use)
await page.getByRole('tab', { name: /lab/i }).click();
await page.getByRole('button', { name: 'A correct paraphrase' }).click();
const t0 = Date.now();
await page.getByRole('button', { name: 'Compare both checkers' }).click();
await page.waitForSelector('text=New: MiniLM + NLI', { timeout: 600000 });
log('lab paraphrase', ((Date.now() - t0) / 1000).toFixed(1), 's');
await page.screenshot({ path: `${OUT}/lab-paraphrase.png`, fullPage: true, clip: await labClip(page) });
await page.getByRole('button', { name: /A contradiction/ }).click();
await page.getByRole('button', { name: 'Compare both checkers' }).click();
await page.waitForSelector('text=New: MiniLM + NLI', { timeout: 120000 });
await page.screenshot({ path: `${OUT}/lab-contradiction.png`, fullPage: true, clip: await labClip(page) });

// Motion explanation: torque -> self-check -> revise -> accepted
await page.getByRole('tab', { name: /Chapter/ }).click();
await page.getByRole('button', { name: /Try a Motion explanation/ }).click();
await page.waitForSelector('#resp');
await page.fill('#resp', 'The acceleration of an object depends on the net torque acting on it and on its mass.');
await page.getByRole('button', { name: 'Check answer' }).click();
await page.waitForSelector('.fb', { timeout: 300000 });
log('torque verdict', await page.locator('.fb').innerText());
await page.screenshot({ path: `${OUT}/motion-torque.png` });
await page.getByRole('button', { name: 'Revise explanation' }).click();
await page.fill('#resp', 'The acceleration of an object depends on the net force acting on it and on its mass.');
await page.getByRole('button', { name: 'Check answer' }).click();
await page.waitForSelector('.fb', { timeout: 300000 });
log('force verdict', await page.locator('.fb').innerText());
await page.screenshot({ path: `${OUT}/motion-force.png` });

// 4. progress / forecast with clearly labelled SIMULATED history
await page.getByRole('tab', { name: /Progress/ }).click();
await page.getByRole('button', { name: /Load SIMULATED/ }).click();
await page.waitForSelector('svg.chart');
await page.screenshot({ path: `${OUT}/progress.png` });
await page.locator('svg.chart').scrollIntoViewIfNeeded();
await page.evaluate(() => { const c = document.querySelector('svg.chart').closest('.card'); window.scrollTo(0, c.getBoundingClientRect().top + window.scrollY - 12); });
const pc = await page.evaluate(() => { const lg = document.querySelector('.legend').getBoundingClientRect().bottom + scrollY; const tabs = document.querySelector('.tabs').getBoundingClientRect().top + scrollY; const banner = document.querySelector('.banner')?.getBoundingClientRect().top + scrollY; return Math.max(0, Math.min(banner - 14, lg + 90 - 720)); });
await page.screenshot({ path: `${OUT}/progress-chart.png`, fullPage: true, clip: { x: 0, y: pc, width: 1280, height: 720 } });

// 5. trust
await page.getByRole('tab', { name: /Trust/ }).click(); await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: `${OUT}/trust.png` });
await page.evaluate(() => window.scrollTo(0, 560));
await page.screenshot({ path: `${OUT}/trust2.png` });
await ctx.close();

// 6. mobile (separate context, phone viewport)
const b = await chromium.launch();
const m = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const mp = await m.newPage();
await mp.goto(BASE); await mp.waitForSelector('#quickstart');
await mp.screenshot({ path: `${OUT}/m-home.png` });
await mp.click('#quickstart'); await mp.waitForSelector('#qtop');
await answerCurrentCorrectly(mp);
await mp.locator('.fb').scrollIntoViewIfNeeded();
await mp.evaluate(() => window.scrollBy(0, -60));
await mp.screenshot({ path: `${OUT}/m-answered.png` });
await mp.evaluate(() => { const el = document.getElementById('chapter-text'); el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); });
await mp.screenshot({ path: `${OUT}/m-source.png` });
await b.close();
log('done');
