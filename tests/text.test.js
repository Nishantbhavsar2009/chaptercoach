import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePassage, splitSentences, stem, levenshtein, findTerm, extractKeyTerms } from '../src/lib/text.js';

test('normalizePassage joins hyphenated wraps and single newlines', () => {
  assert.equal(normalizePassage('photo-\nsynthesis is key.\nIt works.\n\n\nNext   para'), 'photosynthesis is key. It works.\n\nNext para');
});

test('splitSentences keeps offsets, handles decimals and abbreviations', () => {
  const t = 'Water boils at 100.5 degrees, e.g. at sea level. Fig. 2 shows pH. It is neutral at 7.0 exactly!\n\nHeading here\n\nAnother one follows.';
  const s = splitSentences(t);
  assert.equal(s[0].text, 'Water boils at 100.5 degrees, e.g. at sea level.');
  assert.equal(s[1].text, 'Fig. 2 shows pH.');
  assert.equal(s[2].text, 'It is neutral at 7.0 exactly!');
  assert.ok(s[3].heading);
  for (const x of s) assert.equal(t.slice(x.start, x.end), x.text);
});

test('stem / levenshtein / findTerm basics', () => {
  assert.equal(stem('stomata'), 'stomata');
  assert.equal(stem('leaves'), 'leave');
  assert.equal(stem('molecules'), stem('molecule'));
  assert.equal(levenshtein('kitten', 'sitting'), 3);
  assert.deepEqual(findTerm('The carbon dioxide enters', 'Carbon  Dioxide'), [4, 18]);
  assert.equal(findTerm('photosynthesis', 'synthesis'), null);
});

test('extractKeyTerms prefers defined terms and rejects verbs', () => {
  const s = splitSentences('A tissue called xylem carries water. Water is absorbed by roots. The rate of reaction needs heat. The rate depends on heat. Plants absorb water and xylem moves water.');
  const terms = extractKeyTerms(s).map((t) => t.term);
  assert.ok(terms.includes('xylem'));
  assert.ok(terms.includes('water'));
  assert.ok(!terms.includes('absorbed'));
  assert.ok(!terms.includes('needs'));
});
