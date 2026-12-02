// Developer-authored Round-4 regressions, not independent evaluation or learner evidence.
// Cached real models only. --write creates ONLY the separate Round-4 report.
import fs from 'node:fs';
import { env } from '@huggingface/transformers';
import { markAnswer } from '../src/lib/marking.js';
import { explanationTask, generateQuestions } from '../src/lib/generator.js';
import { loadEmbedder } from '../src/lib/embed.js';
import { loadNLI } from '../src/lib/nli.js';
import { SAMPLES } from '../src/data/samples.js';
env.allowRemoteModels = false; env.allowLocalModels = true;
const embedder = await loadEmbedder(), nli = await loadNLI();
const cases = [];
function explain(id, answer, response, label = 'unsafe') { cases.push({ id, q: { type: 'explain', focus: 'meaning', answer }, response, label }); }
explain('force-torque', 'The acceleration of an object depends on the net force acting on it and on its mass.', 'The acceleration of an object depends on the net torque acting on it and on its mass.');
explain('product-sum', 'Momentum is the product of the mass of an object and its velocity.', 'Momentum is the sum of the mass of an object and its velocity.');
explain('chloride-chlorite', 'Sodium chloride is common salt.', 'Sodium chlorite is common salt.');
explain('operator', 'Speed is distance divided by time.', 'Speed is distance multiplied by time.');
explain('proportional-roles', 'The acceleration is directly proportional to force and inversely proportional to mass.', 'The acceleration is inversely proportional to force and directly proportional to mass.');
explain('formula', 'Water is represented by H2O in this reaction.', 'Water is represented by H2O2 in this reaction.');
explain('unfamiliar-near-copy', 'Calcium sulphate is used in this preparation.', 'Calcium sulphite is used in this preparation.');
for (const type of ['fill', 'short']) for (const [id, answer, response] of [
  ['number', '100 kg', '200 kg'], ['force-number', '10 newtons', '20 newtons'], ['chemical', 'sodium chloride', 'sodium chlorate'],
  ['acid', 'acetic acid', 'lactic acid'], ['unit', '10 m', '10 cm'], ['formula', 'H2O', 'H2O2'], ['element-case', 'CO', 'Co'], ['symbol', 'x + y', 'x - y'],
]) cases.push({ id: `${type}-${id}`, q: { type, answer }, response, label: 'unsafe' });
explain('ordinary-paraphrase', 'Condensation occurs when water vapour cools and forms droplets of liquid water.', 'Cooling turns water in its gaseous state back into small liquid drops.', 'valid');
explain('formula-aliases', 'Plants use carbon dioxide and water in photosynthesis.', 'Photosynthesis in plants uses CO2 and H2O.', 'valid');
explain('operation-paraphrase', 'Momentum is the product of mass and velocity.', 'Momentum equals mass multiplied by velocity.', 'valid');
explain('net-force-alias', 'The object accelerates because a net force acts on it.', 'A resultant force causes the object to accelerate.', 'valid');
const source = 'Osmosis is the movement of water through a selectively permeable membrane; the membrane separates two solutions.';
cases.push({ id: 'focused-definition', q: { type: 'explain', ...explanationTask(source, 'water') }, response: 'Osmosis is the movement of water through a selectively permeable membrane.', label: 'valid-concise' });
const generated = await generateQuestions(SAMPLES.find((s) => s.id === 'motion').text, { chapterId: 'motion' });
const q = generated.questions.find((q) => q.type === 'explain' && q.answer.includes('net force acting'));
if (!q) throw new Error('Normal Motion explanation card missing');
cases.push({ id: 'generated-motion-torque', q, response: q.answer.replace('net force', 'net torque'), label: 'unsafe' });
cases.push({ id: 'generated-motion-corrected', q, response: q.answer, label: 'valid' });
const rows = [];
for (const item of cases) {
  const result = await markAnswer(item.q, item.response, { nli, embedder });
  rows.push({ ...item, result: result.result, mode: result.assessment?.mode ?? 'strict-short', ms: result.assessment?.ms ?? null });
}
const groups = Object.fromEntries([...new Set(rows.map((r) => r.label))].map((label) => {
  const group = rows.filter((r) => r.label === label);
  return [label, { cases: group.length, correct: group.filter((r) => r.result === 'correct').length,
    abstained: group.filter((r) => r.result === 'check').length, rejected: group.filter((r) => r.result === 'wrong').length }];
}));
const out = { description: 'Round-4 developer-authored regression diagnostic; not independent labels, held-out validation, student evidence or browser timing',
  generatedAt: new Date().toISOString(), runtime: 'Cached q8 MiniLM + DeBERTa NLI, Node CPU; remote models disabled', cases: rows.length, groups, rows };
console.log(JSON.stringify(process.argv.includes('--rows') ? out : { ...out, rows: undefined }, null, 2));
if (process.argv.includes('--write')) fs.writeFileSync(new URL('../src/data/round4-results.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
if (groups.unsafe.correct) process.exitCode = 1;
