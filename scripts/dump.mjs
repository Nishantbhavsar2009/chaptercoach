import { SAMPLES } from '../src/data/samples.js';
import { generateQuestions } from '../src/lib/generator.js';
import { loadEmbedder } from '../src/lib/embed.js';
const e = await loadEmbedder();
for (const s of SAMPLES) {
  const r = await generateQuestions(s.text, { chapterId: s.id, embedder: e });
  console.log('\n=== ' + s.id);
  r.questions.forEach((q, i) => console.log(`${i + 1}. [${q.type} d${q.difficulty}] ${q.prompt}\n    -> ${q.options ? q.options.map((o, j) => (j === q.answerIndex ? '[' + o + ']' : o)).join(' / ') : q.answer.slice(0, 90)}`));
}
