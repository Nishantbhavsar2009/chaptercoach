// In-browser sentence embeddings (transformers.js, all-MiniLM-L6-v2, quantised ONNX on WASM). No server, no key.
export const EMBED_MODEL = 'Xenova/all-MiniLM-L6-v2';

let pipePromise = null;

/** Lazily load the model. Rejects if it cannot be downloaded (offline etc.) so callers can fall back. */
export function loadEmbedder({ onProgress } = {}) {
  if (!pipePromise) {
    pipePromise = Promise.race([(async () => {
      const { pipeline, env } = await import('@huggingface/transformers');
      env.allowLocalModels = false;
      const extractor = await pipeline('feature-extraction', EMBED_MODEL, {
        dtype: 'q8',
        progress_callback: (p) => onProgress?.(p),
      });
      return {
        name: EMBED_MODEL,
        async embed(texts) {
          const out = await extractor(texts, { pooling: 'mean', normalize: true });
          const dim = out.dims[1];
          return texts.map((_, i) => out.data.slice(i * dim, (i + 1) * dim));
        },
      };
    })(), new Promise((_, rej) => setTimeout(() => rej(new Error('Embedding model load timed out')), 120000))]).catch((e) => { pipePromise = null; throw e; });
  }
  return pipePromise;
}
