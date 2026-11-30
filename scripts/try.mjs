import { SAMPLES } from '../src/data/samples.js';
import { generateQuestions } from '../src/lib/generator.js';
const which = process.argv[2] ?? 'photosynthesis';
const s = SAMPLES.find((x) => x.id === which);
const r = await generateQuestions(s.text, { chapterId: s.id });
console.log(r.analysis.terms.slice(0, 25).map((t) => `${t.term}(${t.score.toFixed(1)}${t.definition ? 'D' : ''})`).join(', '));
console.log(r.stats);
for (const q of r.questions) console.log(`\n[${q.type} d${q.difficulty}] ${q.prompt}\n  ${q.options ? q.options.map((o, i) => (i === q.answerIndex ? '*' : '') + o).join(' | ') : q.answer}\n  grounding ${JSON.stringify(q.grounding)}`);
