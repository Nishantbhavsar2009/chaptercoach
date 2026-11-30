import { SAMPLES } from '../src/data/samples.js';
import { analyzePassage, scoreSentences } from '../src/lib/generator.js';
const s = SAMPLES.find((x) => x.id === process.argv[2]);
const an = analyzePassage(s.text);
for (const x of scoreSentences(an)) console.log(x.score.toFixed(1).padStart(6), x.terms.map(t=>t.term).join('|').slice(0,50).padEnd(50), x.s.text.slice(0, 70));
