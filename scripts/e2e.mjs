// Headless smoke test. Usage: BASE_URL=http://localhost:4173 node scripts/e2e.mjs
// Headless Chromium has no WebGPU, so this exercises the always-on rules+embeddings path, the offline fallback and OCR.
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = process.env.BASE_URL ?? 'http://localhost:4173';
const SHOTS = process.env.SHOTS ?? 'docs/screenshots';
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };

const browser = await chromium.launch();
const errors = [];

async function newPage(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, ...opts });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  return { ctx, page };
}

// ---------- 1. main flow: sample -> questions -> answer -> progress ----------
{
  const { ctx, page } = await newPage();
  const requested = [];
  page.on('request', (r) => requested.push(r.url()));
  await page.goto(BASE);
  await page.waitForSelector('text=Try a sample chapter');
  check('home renders', true);
  check('initial load does not fetch the LLM/OCR/embedding bundles', !requested.some((u) => /lib-|transformers|ort-wasm/.test(u)), `${requested.length} requests`);
  await page.screenshot({ path: `${SHOTS}/01-home.png` });

  const t0 = Date.now();
  await page.locator('.samples').getByRole('button', { name: /Photosynthesis/ }).click();
  await page.waitForSelector('text=Question 1 of', { timeout: 180000 });
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  const flash = await page.locator('.status').first().innerText();
  check('sample -> verified questions', /passed the span\/overlap checks/.test(flash), `${secs}s; ${flash}`);
  check('engine is stated in the UI', /Rules \+ (MiniLM|lexical)/.test(flash));
  await page.screenshot({ path: `${SHOTS}/02-question.png` });

  // answer everything: pick option 1 for MCQ, type garbage for others
  let n = 0, sawHighlight = false;
  for (let i = 0; i < 20; i++) {
    const head = await page.locator('#qtop').innerText().catch(() => '');
    if (!head.startsWith('Question')) break;
    const optCount = await page.locator('button.opt').count();
    if (optCount) await page.locator('button.opt').first().click();
    else { await page.locator('#resp').fill('light energy'); await page.getByRole('button', { name: 'Check answer' }).click(); }
    await page.waitForSelector('blockquote.src', { timeout: 240000 });
    if (i === 0) {
      sawHighlight = (await page.locator('mark.src').count()) === 1;
      await page.screenshot({ path: `${SHOTS}/03-answered-source-highlighted.png` });
    }
    await page.locator('#next').click();
    n++;
  }
  check('answered all questions & source highlighted after answering', n >= 6 && sawHighlight, `${n} questions`);
  await page.waitForSelector('text=Session complete');
  await page.screenshot({ path: `${SHOTS}/04-session-complete.png` });

  await page.getByRole('tab', { name: /Progress/ }).click();
  await page.waitForSelector('text=Retention forecast');
  await page.getByRole('button', { name: /Load SIMULATED/ }).click().catch(() => {});
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: /Load SIMULATED/ }).click();
  await page.waitForSelector('svg.chart');
  await page.waitForSelector('text=Calibrated on');
  check('forecast chart with calibration renders after demo history', true);
  await page.screenshot({ path: `${SHOTS}/05-progress-forecast.png`, fullPage: true });

  // persistence
  await page.reload();
  await page.getByRole('tab', { name: /Progress/ }).click();
  check('progress persists across reload (localStorage)', await page.locator('svg.chart').count() === 1);

  // skip a day -> cards due
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: /Skip one day/ }).first().click();
  const dueTile = await page.locator('.tile').nth(2).innerText();
  check('skip-a-day makes cards due', /^[1-9]/.test(dueTile.trim()), dueTile.replace(/\n/g, ' '));

  // answer-check lab: paraphrase accepted by new, contradiction approved by old marker but flagged by new
  await page.getByRole('tab', { name: /Answer-check lab/ }).click();
  const t1 = Date.now();
  await page.getByRole('button', { name: 'Compare both checkers' }).click();
  await page.waitForSelector('text=Supported by the source', { timeout: 300000 });
  check('lab: correct paraphrase supported by NLI (old marker did not accept it)', /no model: partial|no model: rejected/.test(await page.locator('.grid2').innerText()), `${((Date.now() - t1) / 1000).toFixed(1)}s incl. model download`);
  await page.getByRole('button', { name: /A contradiction/ }).click();
  const t2 = Date.now();
  await page.getByRole('button', { name: 'Compare both checkers' }).click();
  await page.waitForSelector('text=Contradicts the source', { timeout: 120000 });
  const grid = await page.locator('.grid2').innerText();
  check('lab: contradiction approved by old marker, flagged by new', /ACCEPTED as correct/.test(grid) && /Contradicts the source/.test(grid), `${Date.now() - t2} ms warm`);
  await page.screenshot({ path: `${SHOTS}/10-answer-check-lab.png`, fullPage: true });

  // wrong import file is rejected and existing progress is preserved
  await page.getByRole('tab', { name: /Progress/ }).click();
  let dialogMsg = '';
  page.removeAllListeners('dialog');
  page.on('dialog', (d) => { dialogMsg = d.message(); d.accept().catch(() => {}); });
  await page.setInputFiles('input[type=file][accept="application/json"]', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await page.waitForTimeout(500);
  check('importing a wrong file is rejected without erasing progress', /Nothing was imported/.test(dialogMsg) && await page.locator('svg.chart').count() === 1, dialogMsg.slice(0, 60));

  await page.getByRole('tab', { name: /Trust/ }).click();
  await page.waitForSelector('text=Does the verifier catch bad questions');
  await page.screenshot({ path: `${SHOTS}/06-trust.png`, fullPage: true });
  check('trust tab renders eval table', true);

  // mobile
  await ctx.close();
}

// ---------- 1b. instant quick start on a phone: questions + source highlight with no model download ----------
{
  const { ctx, page } = await newPage({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true });
  const requested = [];
  page.on('request', (r) => requested.push(r.url()));
  await page.goto(BASE);
  const t0 = Date.now();
  await page.getByRole('button', { name: /Start the Photosynthesis sample/ }).click();
  await page.waitForSelector('text=Question 1 of', { timeout: 15000 });
  const ms = Date.now() - t0;
  check('quick start shows questions fast with no model download', ms < 5000 && !requested.some((u) => /huggingface|hf\.co|ort-wasm/.test(u)), `${ms} ms`);
  await page.locator('.opts button').first().click();
  await page.waitForSelector('#srcmark');
  check('answering highlights the source sentence', await page.locator('#srcmark').count() === 1);
  check('AI status panel visible in practice', await page.getByRole('heading', { name: 'On-device AI status' }).isVisible());
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
  check('quick start: no horizontal overflow on a phone', !overflow);
  await page.screenshot({ path: `${SHOTS}/00-quickstart-mobile.png`, fullPage: true });
  await ctx.close();
}

// ---------- 1c. Motion entry: one-tap example answers fill the box on a phone, without checking or downloading ----------
{
  const { ctx, page } = await newPage({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true });
  const requested = [];
  page.on('request', (r) => requested.push(r.url()));
  await page.goto(BASE);
  await page.getByRole('button', { name: 'Try a Motion explanation (instant practice)' }).click();
  await page.waitForSelector('text=Question 1 of', { timeout: 15000 });
  const group = page.getByRole('group', { name: /Example answers to try/ });
  check('Motion entry shows labelled example answers', await group.isVisible() && /written by the developer/.test(await group.innerText()));
  await group.getByRole('button', { name: /torque instead of force/ }).click();
  const value = await page.locator('#resp').inputValue();
  check('example answer fills the box, with no check and no model download',
    /net torque/.test(value) && await page.locator('.fb').count() === 0 && !requested.some((u) => /huggingface|hf\.co|ort-wasm/.test(u)));
  check('example answers: no horizontal overflow on a phone', !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)));
  await ctx.close();
}

// ---------- 2. offline fallback: block Hugging Face -> lexical engine still works ----------
{
  const { ctx, page } = await newPage();
  await page.route(/huggingface\.co|hf\.co/, (r) => r.abort());
  await page.goto(BASE);
  await page.getByRole('button', { name: /Force and Newton/ }).click();
  await page.waitForSelector('text=Question 1 of', { timeout: 120000 });
  const flash = await page.locator('.status').first().innerText();
  check('fallback works when the embedding model cannot download', /lexical/.test(flash), flash);
  await ctx.close();
}

// ---------- 3. OCR ----------
{
  const { ctx, page } = await newPage();
  await page.goto(BASE);
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 1100; c.height = 520;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; g.font = '34px Arial';
    const lines = ['Photosynthesis is the process by which green plants', 'make their own food using light energy. Chlorophyll is', 'a green pigment found in the chloroplasts of leaves.', 'Carbon dioxide enters the leaf through tiny pores', 'called stomata and oxygen is released as a by-product.'];
    lines.forEach((l, i) => g.fillText(l, 30, 70 + i * 70));
    return c.toDataURL('image/png');
  });
  fs.writeFileSync('/tmp/ocr-test.png', Buffer.from(dataUrl.split(',')[1], 'base64'));
  await page.setInputFiles('#photo', '/tmp/ocr-test.png');
  await page.waitForFunction(() => document.getElementById('text')?.value.length > 100, null, { timeout: 120000 });
  const txt = await page.inputValue('#text');
  check('OCR turns a photographed page into text', /photosynthesis/i.test(txt) && /stomata/i.test(txt), JSON.stringify(txt.slice(0, 80)));
  await page.screenshot({ path: `${SHOTS}/07-ocr.png` });
  await ctx.close();
}

// ---------- 3b. cold vs warm latency of the neural answer check in the browser (WASM, headless Chromium) ----------
{
  const { ctx, page } = await newPage();
  await page.goto(BASE);
  await page.getByRole('tab', { name: /Answer-check lab/ }).click();
  const t0 = Date.now();
  await page.getByRole('button', { name: 'Compare both checkers' }).click();
  await page.waitForSelector('text=Supported by the source', { timeout: 400000 });
  const cold = Date.now() - t0;
  const t1 = Date.now();
  await page.getByRole('button', { name: 'Compare both checkers' }).click();
  await page.waitForSelector('text=Supported by the source');
  await page.waitForFunction(() => !document.querySelector('button[disabled]'));
  const warm = Date.now() - t1;
  const msText = await page.locator('.grid2').innerText();
  console.log(`LATENCY cold(first use, incl. ~110 MB model download) ${(cold / 1000).toFixed(1)}s; warm check ${warm} ms; in-app timer: ${(msText.match(/(\d+) ms/) ?? [])[1]} ms`);
  check('neural answer check works in a fresh browser context', true);
  await ctx.close();
}

// ---------- 4. mobile layout ----------
{
  const { ctx, page } = await newPage({ viewport: { width: 390, height: 800 }, isMobile: true });
  await page.goto(BASE);
  await page.getByRole('button', { name: /Acids/ }).click();
  await page.waitForSelector('text=Question 1 of', { timeout: 120000 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
  check('no horizontal overflow on a phone-sized screen', !overflow);
  await page.screenshot({ path: `${SHOTS}/08-mobile.png` });
  await ctx.close();
}

check('no uncaught page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
