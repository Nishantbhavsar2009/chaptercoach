import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { launchApp, savedChapter, reference, deferred, flush } from './helpers/ui-harness.js';

const unavailable = async () => { throw new Error('model download unavailable'); };
const reviews = (app) => Object.values(app.store.load().cards).reduce((n, card) => n + card.history.length, 0);
async function answerSaved(app) {
  await app.click('2 · Practice');
  await app.input('resp', reference);
  await app.click('Check answer');
}
async function waitFor(predicate) {
  for (let i = 0; i < 100; i++) { if (predicate()) return; await new Promise((resolve) => setTimeout(resolve, 5)); }
  assert.ok(predicate(), 'UI did not reach the expected state');
}

test('reloaded saved explanation lazily loads models, shows feedback, and schedules only after a rating', async () => {
  let embeddingLoads = 0, nliLoads = 0;
  const app = await launchApp({ saved: savedChapter(), loadEmbedder: async () => { embeddingLoads++; return { embed: async (items) => items.map(() => [1, 0]) }; }, loadNLI: async () => { nliLoads++; return { classify: async () => [{ entailment: 0.98, contradiction: 0.01, neutral: 0.01 }] }; } });
  assert.equal(embeddingLoads, 0); assert.equal(nliLoads, 0);
  await app.click('2 · Practice');
  assert.equal(nliLoads, 0);
  await app.input('resp', reference); await app.click('Check answer'); await app.settle();
  assert.equal(embeddingLoads, 1); assert.equal(nliLoads, 1);
  assert.match(app.text(), /Correct ✓/); assert.equal(reviews(app), 0);
  await app.click('Good'); assert.equal(reviews(app), 1);
  assert.match(app.text(), /Session complete/);
  const reloaded = await launchApp({ storage: app.storage });
  await reloaded.click('2 · Practice');
  assert.match(reloaded.text(), /Nothing due right now/);
  assert.equal(reviews(reloaded), 1);
});

test('rejected NLI download leaves a self-check; retry can recover without prematurely scheduling', async () => {
  let attempts = 0;
  const app = await launchApp({ saved: savedChapter(), loadNLI: async () => {
    if (++attempts === 1) throw new Error('offline');
    return { classify: async () => [{ entailment: 0.98, contradiction: 0.01, neutral: 0.01 }] };
  } });
  await answerSaved(app); await app.settle();
  assert.match(app.text(), /Needs checking/); assert.equal(reviews(app), 0);
  await app.key(app.document.getElementById('qtop'), 'Enter');
  assert.equal(reviews(app), 0, 'global Enter cannot choose a self-rating');
  await app.click('Retry neural check'); await app.settle();
  assert.equal(attempts, 2); assert.match(app.text(), /Correct ✓/); assert.equal(reviews(app), 0);
  await app.click('Good'); assert.equal(reviews(app), 1);
});

for (const pendingModel of ['embedding', 'NLI']) {
  test(`pending ${pendingModel} download can be cancelled into self-check; a late result cannot overwrite it`, async (t) => {
    const pending = deferred();
    const options = pendingModel === 'embedding' ? { loadEmbedder: () => pending.promise } : { loadNLI: () => pending.promise };
    const app = await launchApp({ saved: savedChapter(), ...options });
    const model = pendingModel === 'embedding' ? { embed: async (items) => items.map(() => [1, 0]) } : { classify: async () => [{ entailment: 0.98, contradiction: 0.01, neutral: 0.01 }] };
    t.after(async () => { pending.resolve(model); await app.settle(); });
    await answerSaved(app);
    assert.ok(app.button('Cancel check / self-check')); assert.equal(reviews(app), 0);
    await app.click('Cancel check / self-check');
    assert.match(app.text(), /Needs checking/); assert.equal(reviews(app), 0);
    const feedbackBefore = app.text();
    pending.resolve(model);
    await app.settle();
    assert.equal(app.text(), feedbackBefore, 'late model completion must not replace cancelled feedback');
    assert.equal(reviews(app), 0);
    await app.click('I had it'); assert.equal(reviews(app), 1);
    assert.match(app.text(), /self-rated correct/i);
    assert.match(app.text(), /model verdict[^.]*needs checking/i);
  });
}

test('rejected embedder download still allows NLI feedback or explicit self-check without a schedule', async () => {
  const app = await launchApp({ saved: savedChapter(), loadEmbedder: unavailable, loadNLI: unavailable });
  await answerSaved(app); await app.settle();
  assert.match(app.text(), /Needs checking/); assert.equal(reviews(app), 0);
  await app.click('Partly'); assert.equal(reviews(app), 1);
});

test('rejected NLI inference falls back to explicit self-rating and permits retry', async () => {
  let calls = 0;
  const app = await launchApp({ saved: savedChapter(), loadNLI: async () => ({ classify: async () => {
    if (++calls === 1) throw new Error('WASM inference failed');
    return [{ entailment: 0.98, contradiction: 0.01, neutral: 0.01 }];
  } }) });
  await answerSaved(app); await app.settle();
  assert.match(app.text(), /Needs checking/); assert.equal(reviews(app), 0);
  assert.equal(calls, 1);
  await app.click('Retry neural check'); await app.settle();
  assert.ok(calls >= 2); assert.match(app.text(), /Correct ✓/); assert.equal(reviews(app), 0);
});

for (const pendingInference of ['embedding', 'NLI']) {
  test(`pending ${pendingInference} inference can be cancelled without a late verdict or extra review`, async (t) => {
    const pending = deferred(); let calls = 0;
    const options = pendingInference === 'embedding'
      ? { loadEmbedder: async () => ({ embed: () => { calls++; return pending.promise; } }) }
      : { loadNLI: async () => ({ classify: () => { calls++; return pending.promise; } }) };
    const app = await launchApp({ saved: savedChapter(), ...options });
    const result = pendingInference === 'embedding' ? Array.from({ length: 10 }, () => [1, 0]) : [{ entailment: 0.98, contradiction: 0.01, neutral: 0.01 }];
    t.after(async () => { pending.resolve(result); await app.settle(); });
    await answerSaved(app); await waitFor(() => calls > 0);
    await app.click('Cancel check / self-check');
    assert.match(app.text(), /Needs checking/); assert.equal(reviews(app), 0);
    await app.click('Not really'); assert.equal(reviews(app), 1);
    pending.resolve(result);
    await app.settle();
    assert.equal(reviews(app), 1); assert.match(app.text(), /Session complete/);
    assert.match(app.text(), /self-rated wrong/i);
  });
}

test('a stalled generation download can continue with reduced assistance and creates real practice questions', async (t) => {
  const pending = deferred();
  const app = await launchApp({ loadEmbedder: () => pending.promise });
  const model = { embed: async (items) => items.map(() => [1, 0]) };
  t.after(async () => { pending.resolve(model); await app.settle(); });
  await app.click(/^Photosynthesis \(Biology/);
  assert.equal(app.store.load().chapters.length, 0);
  await app.click('Continue with reduced assistance');
  await waitFor(() => app.store.load().chapters.length === 1 && /Question 1 of/.test(app.text()));
  assert.equal(app.store.load().chapters[0].engine, 'rules+lexical');
  assert.equal(reviews(app), 0);
  pending.resolve(model); await flush();
  assert.match(app.text(), /Question 1 of/); assert.equal(reviews(app), 0);
});

test('lab cancellation unlocks the controls, ignores late completion, and allows another check', async (t) => {
  const pending = deferred();
  const model = { classify: async () => [{ entailment: 0.98, contradiction: 0.01, neutral: 0.01 }] };
  const app = await launchApp({ loadNLI: () => pending.promise });
  t.after(async () => { pending.resolve(model); await app.settle(); });
  await app.click('Answer-check lab'); await app.click('Compare both checkers');
  assert.equal(app.document.getElementById('labtext').disabled, true);
  assert.equal(app.find('select', /Photosynthesis/).disabled, true);
  await app.click('Cancel check');
  assert.match(app.text(), /The check could not run.*cancel/i);
  assert.equal(app.document.getElementById('labtext').disabled, false);
  pending.resolve(model); await app.settle();
  assert.match(app.text(), /The check could not run.*cancel/i);
  await app.click('Compare both checkers'); await app.settle();
  assert.match(app.text(), /Supported by the source/); assert.equal(reviews(app), 0);
});

test('chapter, progress and trust tables have keyboard-focusable labelled scroll regions', async () => {
  const app = await launchApp({ saved: savedChapter() });
  for (const tab of ['1 · Chapter', '3 · Progress & forecast', 'Trust & method']) {
    await app.click(tab);
    const tables = app.document.all().filter((node) => node.tagName === 'TABLE');
    assert.ok(tables.length, `${tab} renders results tables`);
    for (const table of tables) {
      const wrapper = table.parentNode;
      assert.equal(wrapper.className, 'table-scroll');
      assert.equal(wrapper.getAttribute('tabindex'), '0');
      assert.equal(wrapper.getAttribute('role'), 'region');
      assert.ok(wrapper.getAttribute('aria-label'));
    }
  }
});

test('Trust separates the current completeness diagnostic from preserved historical results', async () => {
  const completeness = JSON.parse(await readFile(new URL('../src/data/completeness-results.json', import.meta.url), 'utf8'));
  const app = await launchApp(); await app.click('Trust & method');
  const current = app.find('h2', 'Earlier reciprocal check: separate diagnostic cases').parentNode;
  const historical = app.find('h2', /^Historical Round 2:/).parentNode;
  assert.notEqual(current, historical);
  assert.match(current.textContent, new RegExp(`${completeness.cases} developer-authored regression cases`));
  const groups = completeness.reciprocalCompleteness;
  assert.ok(current.textContent.includes(`${groups.incomplete.supported}/${groups.incomplete.cases} incomplete fragments`));
  assert.ok(current.textContent.includes(`${groups.complete.supported}/${groups.complete.cases} full paraphrases`));
  assert.ok(current.textContent.includes(`${groups['complete-concise'].supported}/${groups['complete-concise'].cases} valid concise answers`));
  assert.match(current.textContent, /No independent student labels or learning outcomes/);
  assert.match(historical.textContent, /saved results describe the previous literal-focus gate/);
  assert.match(historical.textContent, /Historical checker/);
  assert.match(historical.textContent, /historical output is preserved/i);
  assert.doesNotMatch(current.textContent, /Historical checker/);
});

test('reserved imported question IDs are rejected before confirmation and preserve usable progress', async () => {
  const app = await launchApp({ saved: savedChapter({ type: 'short' }) });
  await app.click('3 · Progress & forecast'); const before = app.store.exportJSON();
  for (const id of ['constructor', '__proto__', 'toString']) {
    const incoming = savedChapter({ type: 'short' }); incoming.chapters[0].questions[0].id = id;
    await app.importJSON(incoming);
    assert.equal(app.store.exportJSON(), before, `${id} must not replace current state`);
    assert.match(app.alerts.at(-1), /Nothing was imported.*No valid chapters/);
  }
  assert.equal(app.confirmations.length, 0);
  await app.click('1 · Chapter'); await app.click('3 · Progress & forecast');
  assert.match(app.text(), /By chapter/);
  await app.click('2 · Practice'); await app.input('resp', 'Photosynthesis');
  await app.click('Check answer'); await app.settle(); await app.click('Good');
  assert.equal(reviews(app), 1);
  await app.click('3 · Progress & forecast'); assert.match(app.text(), /reviews logged/);
});

test('duplicate final imported IDs are omitted with accurate counts and cannot collide in practice or progress', async () => {
  const app = await launchApp({ saved: savedChapter({ type: 'short' }) });
  const incoming = savedChapter({ type: 'short' }); const base = incoming.chapters[0].questions[0];
  incoming.chapters[0].questions = ['unique', 'unique', 'x'.repeat(40) + '-first', 'x'.repeat(40) + '-second'].map((id) => ({ ...base, id }));
  incoming.chapters.push({ ...incoming.chapters[0], id: 'other', questions: [{ ...base, id: 'unique' }] });
  await app.click('3 · Progress & forecast'); await app.importJSON(incoming);
  assert.match(app.confirmations.at(-1), /Import 1 chapter\(s\) with 2 valid question\(s\)/);
  assert.match(app.confirmations.at(-1), /1 chapter\(s\) and 3 question\(s\) rejected or omitted/);
  const chapters = app.store.load().chapters;
  assert.equal(chapters.length, 1); assert.equal(chapters[0].questions.length, 2);
  assert.equal(new Set(chapters[0].questions.map((q) => q.id)).size, 2);
  await app.click('2 · Practice');
  for (let i = 0; i < 2; i++) {
    assert.match(app.text(), new RegExp(`Question ${i + 1} of 2`));
    await app.input('resp', 'Photosynthesis'); await app.click('Check answer'); await app.settle(); await app.click('Good');
  }
  assert.equal(reviews(app), 2); assert.equal(Object.keys(app.store.load().cards).length, 2);
  await app.click('3 · Progress & forecast'); assert.match(app.text(), /By chapter/);
  const reloaded = await launchApp({ storage: app.storage });
  await reloaded.click('3 · Progress & forecast'); assert.equal(reviews(reloaded), 2);
});

test('chapter IDs that collide after truncation omit the duplicate chapter and its questions from the preview', async () => {
  const app = await launchApp({ saved: savedChapter({ type: 'short' }) });
  const incoming = savedChapter({ type: 'short' });
  const prefix = 'c'.repeat(60);
  incoming.chapters[0].id = prefix + '-first';
  incoming.chapters.push({ ...incoming.chapters[0], id: prefix + '-second', title: 'Duplicate chapter', questions: [{ ...incoming.chapters[0].questions[0], id: 'different-question' }] });
  await app.click('3 · Progress & forecast'); await app.importJSON(incoming);
  assert.match(app.confirmations.at(-1), /Import 1 chapter\(s\) with 1 valid question\(s\)/);
  assert.match(app.confirmations.at(-1), /1 chapter\(s\) and 1 question\(s\) rejected or omitted/);
  assert.equal(app.store.load().chapters.length, 1); assert.equal(app.store.load().chapters[0].id, prefix);
  await app.click('2 · Practice'); assert.match(app.text(), /Question 1 of 1/);
});

for (const [label, quality, outcome] of [['I had it', 4, 'correct'], ['Partly', 3, 'partial'], ['Not really', 1, 'wrong']]) {
  for (const key of ['Enter', ' ']) {
    test(`self-rating ${label} with ${key === ' ' ? 'Space' : key} commits exactly once and labels the summary honestly`, async () => {
      const app = await launchApp({ saved: savedChapter(), loadNLI: unavailable });
      await answerSaved(app); await app.settle();
      assert.equal(reviews(app), 0);
      await app.key(app.button(label), key);
      assert.equal(reviews(app), 1);
      assert.equal(app.store.load().cards['saved-q0'].history[0].q, quality);
      assert.match(app.text(), new RegExp(`self-rated ${outcome}`, 'i'));
      assert.match(app.text(), /model verdict[^.]*needs checking/i);
    });
  }
}

for (const [rating, quality] of [['Hard', 3], ['Easy', 5]]) {
  test(`focused ${rating} Enter uses native activation and never commits global Good or a second card`, async () => {
    const app = await launchApp({ saved: savedChapter({ type: 'short', count: 2 }) });
    await app.click('2 · Practice'); await app.input('resp', 'Photosynthesis'); await app.click('Check answer'); await app.settle();
    await app.key(app.button(rating), 'Enter');
    assert.equal(reviews(app), 1);
    assert.equal(app.store.load().cards['saved-q0'].history[0].q, quality);
    assert.match(app.text(), /Question 2 of 2/);
  });
}

test('invalid and dismissed imports preserve current data; accepted sanitised import remains authoritative through generation, practice and reload', async () => {
  const app = await launchApp({ saved: savedChapter({ type: 'short' }), loadEmbedder: unavailable });
  await app.click('3 · Progress & forecast');
  const before = app.store.exportJSON();
  await app.importJSON('not json');
  assert.equal(app.store.exportJSON(), before); assert.match(app.alerts[0], /Nothing was imported/);
  assert.equal(app.confirmations.length, 0, 'invalid import should never ask to replace data');
  const incoming = savedChapter({ id: 'imported', type: 'short' });
  incoming.chapters[0].title = '<script>Imported chapter</script>';
  incoming.chapters[0].questions.push({ ...incoming.chapters[0].questions[0], id: 'bad', evidence: { start: 0, end: 9999, text: 'bad' } });
  app.confirmAnswers.push(false); await app.importJSON(incoming);
  assert.equal(app.store.exportJSON(), before);
  app.confirmAnswers.push(true); await app.importJSON(incoming);
  assert.match(app.confirmations.at(-1), /1 question\(s\) rejected or omitted/);
  assert.equal(app.store.load().chapters.length, 1);
  assert.equal(app.store.load().chapters[0].questions.length, 1);
  assert.equal(app.store.load().chapters[0].questions[0].grounding, undefined);
  await app.click('2 · Practice'); assert.match(app.text(), /imported source span \(not re-checked\)/);
  assert.equal(app.document.all().filter((node) => node.tagName === 'SCRIPT').length, 0);
  await app.input('resp', 'Photosynthesis'); await app.click('Check answer'); await app.settle(); await app.click('Good');
  assert.equal(reviews(app), 1);
  await app.click('1 · Chapter');
  await app.click(/^Photosynthesis \(Biology/);
  await waitFor(() => app.store.load().chapters.length === 2 && /Question 1 of/.test(app.text()));
  assert.equal(app.store.load().chapters[1].id, 'imported', 'generation extends the imported state');
  const reload = await launchApp({ storage: app.storage });
  assert.equal(reload.store.load().chapters.length, 2); assert.equal(reviews(reload), 1);
  await reload.click('2 · Practice'); assert.match(reload.text(), /Question 1 of/);
  await flush();
});

test('instant sample start shows questions with no model download, and the AI status panel offers the checker', async () => {
  let embeddingLoads = 0, nliLoads = 0;
  const app = await launchApp({ loadEmbedder: async () => { embeddingLoads++; return { embed: async (items) => items.map(() => [1, 0]) }; }, loadNLI: async () => { nliLoads++; return { classify: async () => [{ entailment: 0.98, contradiction: 0.01, neutral: 0.01 }] }; } });
  assert.match(app.text(), /See it work in 10 seconds/);
  await app.click('▶ Start the Photosynthesis sample (start instantly; AI downloads separately (~110 MB))'); await app.settle();
  assert.match(app.text(), /Question 1 of/);
  assert.match(app.text(), /Instant start/);
  assert.match(app.text(), /On-device AI status/);
  assert.equal(embeddingLoads, 0, 'quick start must not download embeddings');
  assert.equal(nliLoads, 0, 'quick start must not auto-download the NLI model without an unmetered connection');
  await app.click('Load the AI answer checker now (~110 MB, once)'); await app.settle();
  assert.equal(embeddingLoads, 1); assert.equal(nliLoads, 1);
});

for (const connection of [{ type: 'wifi' }, { type: 'ethernet' }, { effectiveType: '4g' }, { saveData: true, type: 'wifi' }]) {
  test(`quick start waits for download choice on ${JSON.stringify(connection)}`, async () => {
    let loads = 0;
    const app = await launchApp({ connection, loadEmbedder: async () => { loads++; return null; }, loadNLI: async () => { loads++; return null; } });
    await app.click(/Start the Photosynthesis sample/); await app.settle();
    assert.equal(loads, 0);
    assert.match(app.text(), /downloads separately/);
    await app.click('Load the AI answer checker now (~110 MB, once)'); await app.settle();
    assert.equal(loads, 2);
  });
}

test('a source correction can be revised before explicit recall rating, without a second download', async () => {
  const saved = savedChapter();
  const q = saved.chapters[0].questions[0];
  q.answer = 'Momentum is the product of mass and velocity.';
  q.focus = 'momentum'; q.prompt = 'How is momentum related to mass and velocity?';
  saved.chapters[0].text = q.answer; q.evidence.text = q.answer; q.evidence.end = q.answer.length;
  let loads = 0;
  const app = await launchApp({ saved, loadNLI: async () => { loads++; return { classify: async (pairs) => pairs.map(() => ({ entailment: .98, contradiction: .01, neutral: .01 })) }; } });
  await app.click('2 · Practice');
  await app.input('resp', q.answer.replace('product', 'sum')); await app.click('Check answer'); await app.settle();
  assert.match(app.text(), /Needs checking/); assert.equal(reviews(app), 0);
  await app.click('Revise explanation');
  assert.equal(app.document.getElementById('resp').value, q.answer.replace('product', 'sum'));
  await app.input('resp', q.answer); await app.click('Check answer'); await app.settle();
  assert.match(app.text(), /Correct ✓/); assert.equal(reviews(app), 0); assert.equal(loads, 1);
  await app.click('Good'); assert.equal(reviews(app), 1); assert.match(app.text(), /next review in 1 day/);
});

test('explanation self-check can bypass all model downloads and still needs a recall rating', async () => {
  let loads = 0;
  const app = await launchApp({ saved: savedChapter(), loadNLI: async () => { loads++; return null; }, loadEmbedder: async () => { loads++; return null; } });
  await app.click('2 · Practice'); await app.input('resp', reference);
  await app.click('Self-check without download'); await app.settle();
  assert.equal(loads, 0); assert.match(app.text(), /Needs checking/); assert.equal(reviews(app), 0);
  await app.click('I had it'); assert.equal(reviews(app), 1);
});

test('Motion explanation entry opens a normal source-backed card without loading models', async () => {
  let loads = 0;
  const app = await launchApp({ loadNLI: async () => { loads++; return null; }, loadEmbedder: async () => { loads++; return null; } });
  await app.click('Try a Motion explanation (instant practice)'); await app.settle();
  assert.equal(loads, 0); assert.match(app.text(), /What does the acceleration of an object depend on/);
  assert.match(app.text(), /Source sentence is highlighted|source sentence is highlighted/);
  const chapter = app.store.load().chapters[0];
  assert.equal(chapter.id, 'motion');
  assert.ok(chapter.questions.length > 1, 'the entry uses the normal generated practice set');
  assert.equal(reviews(app), 0);
});


test('current evidence panel reports false rejection and abstention separately from historical results', async () => {
  const app = await launchApp(); await app.click('Trust & method');
  const panel = app.find('h2', 'Current local evidence — Round 4').parentNode;
  assert.match(panel.textContent, /0\/24 unsafe answers approved/);
  assert.match(panel.textContent, /4\/5 accepted, 0 self-checks, 1 falsely rejected/);
  assert.match(panel.textContent, /17\/24/);
  assert.match(panel.textContent, /not independent validation/);
  assert.match(panel.textContent, /No student trial or physical-device timing/);
});

test('rating a corrected Motion answer immediately shows its next review while practice continues', async () => {
  const app = await launchApp(); await app.click('Try a Motion explanation (instant practice)'); await app.settle();
  await app.input('resp', 'Acceleration depends on net torque and mass.'); await app.click('Self-check without download');
  assert.match(app.text(), /Meaning requested by this question/);
  await app.click('Revise explanation'); await app.input('resp', 'Acceleration depends on net force and mass.');
  await app.click('Self-check without download'); await app.click('I had it');
  assert.equal(reviews(app), 1); assert.match(app.text(), /Question 2 of/);
  assert.match(app.text(), /Next review for this card: in 1 day/);
  assert.match(app.text(), /source was shown/);
});

test('accessibility structure: main landmark holds the tabpanel, nav holds the tablist, controls are named', async () => {
  const app = await launchApp({ saved: savedChapter() });
  const all = app.document.all();
  const main = all.find((n) => n.tagName === 'MAIN');
  assert.ok(main, 'a <main> landmark exists');
  assert.equal(main.getAttribute('role'), null, 'main keeps its landmark role');
  assert.ok(main.children.some((n) => n.getAttribute('role') === 'tabpanel'), 'tabpanel sits inside main');
  const nav = all.find((n) => n.tagName === 'NAV');
  assert.equal(nav.getAttribute('role'), null, 'nav keeps its landmark role');
  assert.ok(nav.children.some((n) => n.getAttribute('role') === 'tablist'), 'tablist sits inside nav');
  const photo = app.document.getElementById('photo');
  assert.ok(photo.getAttribute('aria-label'), 'hidden OCR file input has an accessible name');
  assert.equal(photo.getAttribute('tabindex'), '-1', 'hidden file input is not an invisible tab stop');
  assert.ok(!all.some((n) => n.tagName === 'SPAN' && n.getAttribute('aria-label') && !n.getAttribute('role')), 'no aria-label on role-less spans');
  await app.click('2 · Practice');
  await app.click('Trust & method');
  const regions = app.document.all().filter((n) => n.getAttribute('role') === 'region' && /^Scrollable table/.test(n.getAttribute('aria-label') ?? ''));
  assert.ok(regions.length >= 2);
  assert.equal(new Set(regions.map((n) => n.getAttribute('aria-label'))).size, regions.length, 'scrollable table regions have unique names');
});

test('index.html: skip link targets main; social preview tags are present', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<a class="skip" href="#main">/);
  for (const tag of ['og:title', 'og:description', 'og:image', 'twitter:card']) assert.match(html, new RegExp(`(property|name)="${tag}"`));
  assert.match(html, /<html lang="en">/);
});

test('Motion entry offers labelled one-tap example answers that fill the box without checking or downloading', async () => {
  let loads = 0;
  const app = await launchApp({ loadNLI: async () => { loads++; return null; }, loadEmbedder: async () => { loads++; return null; } });
  await app.click('Try a Motion explanation (instant practice)'); await app.settle();
  assert.match(app.text(), /Example answers to try/);
  assert.match(app.text(), /written by the developer/);
  await app.click(/^Subtly wrong: torque instead of force/);
  const box = app.document.getElementById('resp');
  assert.match(box.value ?? box.textContent, /net torque/);
  assert.equal(loads, 0, 'filling an example does not load models');
  assert.equal(reviews(app), 0);
  assert.doesNotMatch(app.text(), /Needs checking|Correct ✓|Not quite/, 'filling does not check');
  await app.click(/^Correct, in my own words/);
  assert.match(app.document.getElementById('resp').value ?? '', /mass/);
});

test('example answers show their full text and announce the fill politely', async () => {
  const app = await launchApp(); await app.click('Try a Motion explanation (instant practice)'); await app.settle();
  assert.match(app.text(), /depends on the net torque acting on it and on its mass/, 'full example text is visible, not only a tooltip');
  await app.click(/^Subtly wrong: torque instead of force/);
  const live = app.document.all().find((n) => n.getAttribute?.('aria-live') === 'polite' && /Example answer filled in/.test(n.textContent));
  assert.ok(live, 'a polite live region announces the fill');
  assert.match(live.textContent, /Check answer/);
});
