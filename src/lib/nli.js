// Small natural-language-inference classifier, in the browser (transformers.js, ONNX, WASM).
// Model: Xenova/nli-deberta-v3-xsmall (ONNX port of cross-encoder/nli-deberta-v3-xsmall, Apache-2.0, ~87 MB 8-bit).
// Verified label order from config.json: 0 = contradiction, 1 = entailment, 2 = neutral.
export const NLI_MODEL = 'Xenova/nli-deberta-v3-xsmall';
import { withTimeout } from './async.js';
export const NLI_MAX_TOKENS = 256; // longer premise+hypothesis pairs are NOT scored (never silently truncated)
export const INFERENCE_TIMEOUT_MS = 20000;
let p = null;

export function createNLIClassifier(tok, model, { timeoutMs = INFERENCE_TIMEOUT_MS } = {}) {
  const idx = Object.fromEntries(Object.entries(model.config.id2label).map(([i, label]) => [String(label).toLowerCase(), +i]));
  if (idx.contradiction == null || idx.entailment == null || idx.neutral == null) throw new Error('Unexpected NLI label map');
  return {
    name: NLI_MODEL,
    async classify(pairs) {
      const out = [];
      for (const [premise, hypothesis] of pairs) {
        const inputs = tok([premise], { text_pair: [hypothesis], padding: true, truncation: false });
        const len = inputs.input_ids.dims[1];
        if (len > NLI_MAX_TOKENS) { out.push({ tooLong: true, tokens: len }); continue; }
        const { logits } = await withTimeout(model(inputs), timeoutMs, 'The answer check');
        const a = Array.from(logits.data);
        const m = Math.max(...a), e = a.map((x) => Math.exp(x - m)), s = e.reduce((x, y) => x + y, 0);
        out.push({ contradiction: e[idx.contradiction] / s, entailment: e[idx.entailment] / s, neutral: e[idx.neutral] / s });
      }
      return out;
    },
  };
}

export function loadNLI({ onProgress, timeoutMs = 180000 } = {}) {
  if (!p) {
    p = withTimeout((async () => {
      const { AutoTokenizer, AutoModelForSequenceClassification, env } = await import('@huggingface/transformers');
      if (env.allowRemoteModels) env.allowLocalModels = false;
      const tok = await AutoTokenizer.from_pretrained(NLI_MODEL);
      const model = await AutoModelForSequenceClassification.from_pretrained(NLI_MODEL, { dtype: 'q8', progress_callback: (x) => onProgress?.(x) });
      return createNLIClassifier(tok, model);
    })(), timeoutMs, 'Loading the answer-checking model').catch((e) => { p = null; throw e; });
  }
  return p;
}
