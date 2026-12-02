// Integration harness for the actual app entrypoint. This intentionally models only
// DOM APIs used by ChapterCoach; it does not test browser layout or WASM models.
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import * as generator from '../../src/lib/generator.js';
import * as marking from '../../src/lib/marking.js';
import * as assess from '../../src/lib/assess.js';
import * as sm2 from '../../src/lib/sm2.js';
import * as forecast from '../../src/lib/forecast.js';
import * as llm from '../../src/lib/llm.js';
import * as demo from '../../src/lib/demo.js';
import * as text from '../../src/lib/text.js';
import * as storeExports from '../../src/lib/store.js';
import { SAMPLES } from '../../src/data/samples.js';

const withoutImports = (source) => source.replace(/^import\s[\s\S]*?;\s*$/gm, '');
export const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
export const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

class Node {
  constructor(document, tag = null, content = '') {
    this.ownerDocument = document; this.tagName = tag?.toUpperCase();
    this.nodeType = tag ? 1 : 3; this.children = []; this.parentNode = null;
    this.listeners = {}; this.attributes = {}; this._text = content;
    this.disabled = false; this.value = ''; this.offsetTop = 0; this.clientHeight = 400;
  }
  get textContent() { return this._text + this.children.map((x) => x.textContent).join(''); }
  set textContent(value) { this._text = String(value); this.children = []; }
  setAttribute(name, value) { this.attributes[name] = String(value); if (name === 'id') this.id = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  append(...children) {
    for (const child of children) {
      if (child == null) continue;
      const node = child.nodeType ? child : this.ownerDocument.createTextNode(String(child));
      node.parentNode = this; this.children.push(node);
      if (this.tagName === 'TEXTAREA') this.value = this.textContent;
    }
  }
  replaceChildren(...children) { this.children = []; this._text = ''; this.append(...children); }
  addEventListener(type, callback) { (this.listeners[type] ??= []).push(callback); }
  focus() { this.ownerDocument.activeElement = this; }
  contains(other) { return this === other || this.children.some((child) => child.contains(other)); }
  closest(selector) {
    const tags = selector.split(',').map((s) => s.trim().toUpperCase());
    for (let node = this; node; node = node.parentNode) if (tags.includes(node.tagName)) return node;
    return null;
  }
  dispatch(type, props = {}) {
    const event = { type, target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...props };
    for (let node = this; node; node = node.parentNode) {
      for (const callback of node.listeners[type] ?? []) {
        const result = callback(event);
        if (result?.then) this.ownerDocument.pending.push(result);
      }
    }
    return event;
  }
  click() { if (!this.disabled) this.dispatch('click'); }
}

class Document extends Node {
  constructor() {
    super(null, '#document'); this.ownerDocument = this; this.pending = []; this.activeElement = null;
    this.app = this.createElement('div'); this.app.id = 'app'; this.append(this.app);
  }
  createElement(tag) { return new Node(this, tag); }
  createElementNS(_ns, tag) { return this.createElement(tag); }
  createTextNode(value) { return new Node(this, null, value); }
  all() { const visit = (node) => [node, ...node.children.flatMap(visit)]; return visit(this.app); }
  getElementById(id) { return this.all().find((node) => node.id === id) ?? null; }
}

export async function launchApp({ saved = null, storage = null, connection = null, loadEmbedder = async () => ({ embed: async (items) => items.map(() => [1, 0]) }), loadNLI = async () => ({ classify: async (pairs) => pairs.map(() => ({ entailment: 0.98, contradiction: 0.01, neutral: 0.01 })) }) } = {}) {
  const document = new Document();
  const entries = storage ?? new Map(saved ? [['chaptercoach.v1', JSON.stringify(saved)]] : []);
  const localStorage = { getItem: (key) => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: (key) => entries.delete(key) };
  const confirmations = [], alerts = [], confirmAnswers = [];
  const scope = { ...generator, ...marking, ...assess, ...sm2, ...forecast, ...llm, ...demo, ...text,
    SAMPLES, navigator: { connection }, document, localStorage, setTimeout, clearTimeout, performance, Blob, URL, AbortController,
    window: { scrollY: 0, scrollTo() {} }, location: { reload() {} },
    confirm: (message) => { confirmations.push(message); return confirmAnswers.shift() ?? true; },
    alert: (message) => alerts.push(message),
    loadEmbedder, loadNLI, EMBED_MODEL: 'mock-embedding-model', NLI_MODEL: 'mock-nli-model',
    webgpuAvailable: async () => ({ ok: false, reason: 'Disabled in integration harness' }),
    ocrImage: async () => { throw new Error('OCR not exercised'); },
  };
  const storeSource = withoutImports(await readFile(new URL('../../src/lib/store.js', import.meta.url), 'utf8')).replace(/\bexport\s+(?=(?:async\s+)?(?:function|const|let|class)\b)/g, '');
  scope.store = vm.runInNewContext(`${storeSource}\n;({ ${Object.keys(storeExports).join(',')} })`, { ...sm2, ...text, localStorage }, { filename: 'src/lib/store.js' });
  for (const [name, path] of Object.entries({ EVAL: 'eval-results', ASSESS: 'assess-heldout', CHALLENGE: 'challenge-results', COMPLETENESS: 'completeness-results', ROUND4: 'round4-results', EVAL4: 'round4-evaluations' })) {
    scope[name] = JSON.parse(await readFile(new URL(`../../src/data/${path}.json`, import.meta.url), 'utf8'));
  }
  // async.js is a real application utility. Include its exports once the recovery
  // implementation exists; the original entrypoint does not import it.
  try { Object.assign(scope, await import('../../src/lib/async.js')); } catch (error) { if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error; }
  vm.runInNewContext(withoutImports(await readFile(new URL('../../src/main.js', import.meta.url), 'utf8')), scope, { filename: 'src/main.js' });
  await flush();
  const find = (tag, label) => document.all().find((node) => node.tagName === tag.toUpperCase() && (typeof label === 'string' ? node.textContent === label : label.test(node.textContent)));
  const button = (label) => { const node = find('button', label); if (!node) throw new Error(`Missing button ${label}; page: ${document.app.textContent}`); return node; };
  const click = async (label) => { button(label).click(); await flush(); };
  const input = async (id, value) => { const node = document.getElementById(id); if (!node) throw new Error(`Missing input #${id}`); node.value = value; node.dispatch('input'); await flush(); };
  const key = async (node, value) => {
    node.focus(); const event = node.dispatch('keydown', { key: value });
    // Native buttons activate on Enter (keydown) and Space (keyup). Simulate that
    // default separately from bubbling so a global shortcut can be detected.
    if (value === ' ') node.dispatch('keyup', { key: value });
    if (node.tagName === 'BUTTON' && !event.defaultPrevented && (value === 'Enter' || value === ' ')) node.click();
    await flush();
  };
  const importJSON = async (value) => {
    const node = document.all().find((el) => el.tagName === 'INPUT' && el.getAttribute('accept') === 'application/json');
    node.files = [{ text: async () => typeof value === 'string' ? value : JSON.stringify(value) }]; node.dispatch('change'); await flush();
  };
  return { document, storage: entries, store: scope.store, button, click, input, key, importJSON, find, confirmations, confirmAnswers, alerts,
    text: () => document.app.textContent,
    settle: async () => { await Promise.all(document.pending); await flush(); },
  };
}

export const reference = 'Photosynthesis is the process by which green plants make their own food using light energy.';
export function savedChapter({ type = 'explain', count = 1, id = 'saved' } = {}) {
  return { v: 1, activeChapter: id, chapters: [{ id, title: 'Saved biology', text: reference, engine: 'rules+lexical', questions: Array.from({ length: count }, (_, i) => ({
    id: `${id}-q${i}`, type, prompt: type === 'explain' ? 'Explain photosynthesis.' : 'Name the process.', answer: type === 'explain' ? reference : 'Photosynthesis',
    focus: 'photosynthesis', difficulty: 2, evidence: { start: 0, end: reference.length, text: reference, sentenceIdx: 0 },
    engine: 'rules+lexical', grounding: { ok: true, answerCoverage: 1, overlap: 1 },
  })) }], cards: {}, clockOffsetDays: 0 };
}
