// Opt-in browser regressions. Start the local preview first:
// BASE_URL=http://localhost:4173 node scripts/workflow-e2e.mjs
// Uses real DOM/native keyboard actions and blocks all remote downloads. These
// checks cover failure/recovery, not successful neural inference or its speed.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:4173';
const ORIGIN = new URL(BASE).origin;
const KEY = 'chaptercoach.v1';
const REFERENCE = 'Photosynthesis is the process by which green plants make their own food using light energy.';
const MODEL_REQUEST = /huggingface\.co|hf\.co|xethub|cdn-lfs|onnx|tokenizer/i;
const saved = (type = 'explain', count = 1) => ({
  v: 1, activeChapter: 'saved', cards: {}, clockOffsetDays: 0,
  chapters: [{ id: 'saved', title: 'Saved biology', text: REFERENCE, engine: 'rules+lexical', questions: Array.from({ length: count }, (_, i) => ({
    id: `saved-q${i}`, type, prompt: type === 'explain' ? 'Explain photosynthesis.' : 'Name the process.',
    answer: type === 'explain' ? REFERENCE : 'Photosynthesis', focus: 'photosynthesis', difficulty: 2,
    evidence: { start: 0, end: REFERENCE.length, text: REFERENCE, sentenceIdx: 0 },
    grounding: { ok: true, answerCoverage: 1, overlap: 1 }, engine: 'rules+lexical',
  })) }],
});
const readState = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY);
const reviewCount = (state) => Object.values(state.cards).reduce((n, card) => n + card.history.length, 0);
const browser = await chromium.launch();
let passed = 0, failed = 0;

async function run(name, { data = saved(), mobile = false, holdDownloads = false } = {}, work) {
  const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 860 }, serviceWorkers: 'block' });
  let releaseDownloads;
  const held = new Promise((resolve) => { releaseDownloads = resolve; });
  let hold = holdDownloads;
  const blocked = [], errors = [];
  // No files/credentials are uploaded and no weights are downloaded. Local app
  // assets still load normally; external fonts, models and WASM CDNs are blocked.
  await context.route('**/*', async (route) => {
    const url = route.request().url();
    if (new URL(url).origin === ORIGIN) return route.continue();
    blocked.push(url);
    if (hold && MODEL_REQUEST.test(url)) await held;
    await route.abort().catch(() => {}); // context close may cancel a held route
  });
  await context.addInitScript(({ key, value }) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(value));
  }, { key: KEY, value: data });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror', (error) => errors.push(error.message));
  const release = () => { hold = false; releaseDownloads(); };
  try {
    await page.goto(BASE);
    await page.getByRole('tab', { name: '1 · Chapter', exact: true }).waitFor();
    await work({ page, blocked, release });
    assert.deepEqual(errors, [], 'no uncaught browser errors');
    passed++; console.log(`PASS ${name}`);
  } catch (error) {
    failed++; console.error(`FAIL ${name}\n${error.stack ?? error}`);
  } finally {
    release(); await context.close();
  }
}

async function openPractice(page, answer = REFERENCE) {
  await page.getByRole('tab', { name: '2 · Practice', exact: true }).click();
  await page.locator('#resp').fill(answer);
  await page.getByRole('button', { name: 'Check answer', exact: true }).click();
}

try {
  for (const [label, quality, outcome] of [['I had it', 4, 'correct'], ['Partly', 3, 'partial'], ['Not really', 1, 'wrong']]) {
    for (const key of ['Enter', 'Space']) {
      await run(`native ${key}: ${label}; lazy offline self-check and saved reload`, {}, async ({ page, blocked }) => {
        assert.equal(blocked.filter((url) => MODEL_REQUEST.test(url)).length, 0, 'initial chapter view must not fetch models');
        await page.reload();
        await page.getByRole('tab', { name: '2 · Practice', exact: true }).click();
        assert.equal(blocked.filter((url) => MODEL_REQUEST.test(url)).length, 0, 'opening a saved question must not load NLI');
        await page.locator('#resp').fill(REFERENCE);
        await page.getByRole('button', { name: 'Check answer', exact: true }).click();
        await page.locator('.fb').filter({ hasText: 'Needs checking' }).waitFor();
        assert.ok(blocked.some((url) => MODEL_REQUEST.test(url)), 'real model download request was blocked');
        assert.equal(reviewCount(await readState(page)), 0);
        await page.locator('#qtop').focus(); await page.keyboard.press('Enter');
        assert.equal(reviewCount(await readState(page)), 0, 'global Enter must not select a self-rating');
        await page.getByRole('button', { name: label, exact: true }).press(key);
        await page.getByRole('heading', { name: 'Session complete', exact: true }).waitFor();
        const state = await readState(page);
        assert.equal(reviewCount(state), 1); assert.equal(state.cards['saved-q0'].history[0].q, quality);
        assert.match(await page.locator('.qlist').innerText(), new RegExp(`self-rated ${outcome}`));
        assert.match(await page.locator('.qlist').innerText(), /model verdict: needs checking/);
        await page.reload(); await page.getByRole('tab', { name: '2 · Practice', exact: true }).click();
        await page.getByRole('heading', { name: 'Nothing due right now', exact: true }).waitFor();
        assert.equal(reviewCount(await readState(page)), 1);
      });
    }
  }

  for (const [rating, quality] of [['Hard', 3], ['Easy', 5]]) {
    await run(`focused ${rating} Enter schedules its native rating once`, { data: saved('short', 2) }, async ({ page }) => {
      await openPractice(page, 'Photosynthesis');
      await page.getByRole('button', { name: rating, exact: true }).press('Enter');
      await page.getByRole('heading', { name: 'Question 2 of 2', exact: true }).waitFor();
      const state = await readState(page);
      assert.equal(reviewCount(state), 1); assert.equal(state.cards['saved-q0'].history[0].q, quality);
    });
  }

  await run('invalid, dismissed and sanitised imports; practice and reload preserve accepted state', { data: saved('short') }, async ({ page }) => {
    await page.getByRole('tab', { name: '3 · Progress & forecast', exact: true }).click();
    const before = await readState(page);
    const upload = (value) => page.locator('input[type=file][accept="application/json"]').setInputFiles({ name: 'progress.json', mimeType: 'application/json', buffer: Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)) });
    const invalidDialog = page.waitForEvent('dialog');
    const invalidUpload = upload('invalid JSON');
    const alert = await invalidDialog; assert.match(alert.message(), /Nothing was imported/); await alert.accept();
    await invalidUpload;
    assert.deepEqual(await readState(page), before);
    const incoming = saved('short'); incoming.chapters[0].title = '<script>Imported title</script>';
    incoming.chapters[0].questions.push({ ...incoming.chapters[0].questions[0], id: 'bad', evidence: { start: 0, end: 9999, text: 'invalid' } });
    const cancelledDialog = page.waitForEvent('dialog'); const cancelledUpload = upload(incoming);
    const cancelled = await cancelledDialog; assert.match(cancelled.message(), /REPLACES/); await cancelled.dismiss();
    await cancelledUpload;
    assert.deepEqual(await readState(page), before);
    const acceptedDialog = page.waitForEvent('dialog'); const acceptedUpload = upload(incoming);
    const accepted = await acceptedDialog; assert.match(accepted.message(), /1 question\(s\) rejected or omitted/); await accepted.accept();
    await acceptedUpload;
    await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).chapters[0].title.includes('Imported title'), KEY);
    const state = await readState(page);
    assert.equal(state.chapters[0].questions.length, 1); assert.equal(state.chapters[0].questions[0].grounding, undefined);
    assert.equal(await page.locator('script').filter({ hasText: 'Imported title' }).count(), 0);
    await openPractice(page, 'Photosynthesis');
    await page.getByRole('button', { name: 'Good', exact: true }).click();
    await page.getByRole('heading', { name: 'Session complete', exact: true }).waitFor();
    await page.reload(); await page.getByRole('tab', { name: '2 · Practice', exact: true }).click();
    await page.getByRole('heading', { name: 'Nothing due right now', exact: true }).waitFor();
    assert.equal(reviewCount(await readState(page)), 1);
    assert.equal((await readState(page)).chapters[0].title, incoming.chapters[0].title);
  });

  await run('390px Trust tables stay inside the viewport and expose focusable scrolling', { mobile: true }, async ({ page }) => {
    await page.getByRole('tab', { name: 'Trust & method', exact: true }).click();
    const measurements = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth, width: document.documentElement.scrollWidth,
      tables: [...document.querySelectorAll('table')].map((table) => {
        const wrapper = table.parentElement, bounds = wrapper.getBoundingClientRect();
        return { className: wrapper.className, tabIndex: wrapper.tabIndex, role: wrapper.getAttribute('role'), label: wrapper.getAttribute('aria-label'),
          client: wrapper.clientWidth, scroll: wrapper.scrollWidth, left: bounds.left, right: bounds.right, overflow: getComputedStyle(wrapper).overflowX };
      }),
    }));
    assert.ok(measurements.width <= measurements.viewport + 1, 'page must not overflow horizontally');
    assert.ok(measurements.tables.length >= 3);
    for (const table of measurements.tables) {
      assert.equal(table.className, 'table-scroll'); assert.equal(table.tabIndex, 0); assert.equal(table.role, 'region'); assert.ok(table.label);
      assert.ok(['auto', 'scroll'].includes(table.overflow)); assert.ok(table.left >= -1 && table.right <= measurements.viewport + 1);
    }
    assert.ok(measurements.tables.some((table) => table.scroll > table.client), 'at least one wide results table needs horizontal scrolling');
    const wrapper = page.locator('.table-scroll').first(); await wrapper.focus();
    assert.equal(await wrapper.evaluate((node) => document.activeElement === node), true);
    await wrapper.press('ArrowRight');
  });

  await run('pending model downloads: cancel practice and lab, retry without creating reviews', { holdDownloads: true }, async ({ page, blocked, release }) => {
    const modelRequest = page.waitForRequest((request) => new URL(request.url()).origin !== ORIGIN && MODEL_REQUEST.test(request.url()));
    await openPractice(page);
    await modelRequest;
    await page.waitForFunction(() => Boolean(document.querySelector('button') && [...document.querySelectorAll('button')].some((button) => button.textContent === 'Cancel check / self-check')));
    await page.getByRole('button', { name: 'Cancel check / self-check', exact: true }).click();
    await page.locator('.fb').filter({ hasText: 'Needs checking' }).waitFor();
    assert.equal(reviewCount(await readState(page)), 0);
    await page.getByRole('tab', { name: 'Answer-check lab', exact: true }).click();
    await page.getByRole('button', { name: 'Compare both checkers', exact: true }).click();
    assert.equal(await page.locator('#labtext').isDisabled(), true);
    await page.getByRole('button', { name: 'Cancel check', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: /cancel/i }).waitFor();
    assert.equal(await page.locator('#labtext').isDisabled(), false);
    release();
    await page.getByRole('button', { name: 'Compare both checkers', exact: true }).click();
    await page.getByRole('button', { name: 'Compare both checkers', exact: true }).waitFor({ state: 'visible' });
    assert.ok(blocked.some((url) => MODEL_REQUEST.test(url)), 'the retry attempted actual model loading');
    assert.equal(reviewCount(await readState(page)), 0);
    await page.getByRole('tab', { name: '2 · Practice', exact: true }).click();
    await page.getByRole('button', { name: 'Retry neural check', exact: true }).click();
    await page.locator('.fb').filter({ hasText: 'Needs checking' }).waitFor();
    assert.equal(reviewCount(await readState(page)), 0);
  });
  await run('Round 4: explicit downloads and correction before recall rating', {}, async ({ page, blocked }) => {
    await page.evaluate(() => Object.defineProperty(navigator, 'connection', { configurable: true, value: { effectiveType: '4g', type: 'wifi' } }));
    await page.getByRole('button', { name: 'Try a Motion explanation (instant practice)', exact: true }).click();
    await page.locator('#resp').waitFor();
    assert.equal(blocked.some((url) => MODEL_REQUEST.test(url)), false, 'fast connection does not authorize a model transfer');
    await page.locator('#resp').fill('The acceleration depends on net torque and mass.');
    await page.getByRole('button', { name: 'Self-check without download', exact: true }).click();
    await page.locator('.fb').filter({ hasText: 'Needs checking' }).waitFor();
    assert.equal(reviewCount(await readState(page)), 0);
    await page.getByRole('button', { name: 'Revise explanation', exact: true }).click();
    assert.match(await page.locator('#resp').inputValue(), /torque/);
    await page.locator('#resp').fill('The acceleration depends on net force and mass.');
    await page.getByRole('button', { name: 'Self-check without download', exact: true }).click();
    assert.equal(reviewCount(await readState(page)), 0);
    await page.getByRole('button', { name: 'I had it', exact: true }).click();
    assert.equal(reviewCount(await readState(page)), 1);
    const reviewed = Object.values((await readState(page)).cards).find((card) => card.history.length);
    assert.equal(reviewed.interval, 1, 'source-assisted correction schedules soon');
    assert.equal(blocked.some((url) => MODEL_REQUEST.test(url)), false);
  });
} finally {
  await browser.close();
}
console.log(`${passed} passed; ${failed} failed. Remote model files were blocked; no neural-success or latency claim.`);
if (failed) process.exitCode = 1;
