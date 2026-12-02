// In-browser sentence embeddings (transformers.js, all-MiniLM-L6-v2, quantised ONNX on WASM). No server, no key.
export const EMBED_MODEL = 'Xenova/all-MiniLM-L6-v2';
import { withTimeout } from './async.js';

let pipePromise = null;

export function createEmbedder(extractor, { timeoutMs = 20000 } = {}) {
  return {
    name: EMBED_MODEL,
    async embed(texts) {
      const out = await withTimeout(extractor(texts, { pooling: 'mean', normalize: true }), timeoutMs, 'Embedding inference');
      const dim = out.dims[1];
      return texts.map((_, i) => out.data.slice(i * dim, (i + 1) * dim));
    },
  };
}

/** Lazily load the model. Rejects if it cannot be downloaded (offline etc.) so callers can fall back. */
export function loadEmbedder({ onProgress, timeoutMs = 120000 } = {}) {
  if (!pipePromise) {
    pipePromise = withTimeout((async () => {
      const { pipeline, env } = await import('@huggingface/transformers');
      if (env.allowRemoteModels) env.allowLocalModels = false;
      const extractor = await pipeline('feature-extraction', EMBED_MODEL, {
        dtype: 'q8',
        progress_callback: (p) => onProgress?.(p),
      });
      return createEmbedder(extractor);
    })(), timeoutMs, 'Embedding model load').catch((e) => { pipePromise = null; throw e; });
  }
  return pipePromise;
}
