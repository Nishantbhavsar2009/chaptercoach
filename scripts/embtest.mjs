import { loadEmbedder } from '../src/lib/embed.js';
import { cosine } from '../src/lib/grounding.js';
const t0 = Date.now();
const e = await loadEmbedder();
console.log('loaded', Date.now() - t0, 'ms');
const [a, b, c] = await e.embed(['Photosynthesis makes food using light', 'plants produce glucose from sunlight', 'a gun recoils when fired']);
console.log(cosine(a, b).toFixed(3), cosine(a, c).toFixed(3));
