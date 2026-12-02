// Real-model regression for the exact failures reported in REVIEW2.md. Usage: node scripts/regress-review2.mjs
import { loadEmbedder } from '../src/lib/embed.js';
import { loadNLI } from '../src/lib/nli.js';
import { markAnswer } from '../src/lib/marking.js';
const e = await loadEmbedder(), n = await loadNLI();
const q = { type: 'explain', focus: 'carbon dioxide', answer: 'A plant needs three raw materials for photosynthesis: carbon dioxide, water and sunlight.' };
const inertia = { type: 'explain', focus: 'inertia', answer: 'Inertia is the tendency of an object to resist any change in its state of motion.' };
const cases = [
  [q, 'A plant needs sunlight.', 'check'], [q, 'Plants need raw materials for photosynthesis.', 'check'],
  // Valid concise answers may need self-check because the full source meaning includes the other materials.
  [q, 'Carbon dioxide is one of the three raw materials a plant needs for photosynthesis.', 'check'],
  [q, 'A plant needs carbon dioxide, water and sunlight for photosynthesis.', 'check'],
  [q, 'Plants require carbon dioxide, water and sunlight to carry out photosynthesis.', 'correct'],
  [q, (q.answer + ' ').repeat(15) + ' Carbon dioxide prevents photosynthesis and sunlight kills every green plant.', 'check'],
  [inertia, 'Inertia is not the tendency of an object to resist any change in its state of motion.', 'wrong'],
  [{ type: 'fill', answer: 'carbon dioxide' }, "isn't carbon dioxide", 'wrong'], [{ type: 'fill', answer: 'carbon dioxide' }, 'carbon dioxide or oxygen', 'wrong'],
  [{ type: 'fill', answer: 'sodium chloride' }, 'sodium chloride or glucose', 'wrong'],
];
let bad = 0;
for (const [qq, a, want] of cases) {
  const m = await markAnswer(qq, a, { embedder: e, nli: n });
  const ok = m.result === want; if (!ok) bad++;
  console.log(ok ? 'PASS' : 'FAIL', m.result.padEnd(8), `(want ${want})`, m.assessment?.mode ?? '', '|', a.slice(0, 70));
}
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
