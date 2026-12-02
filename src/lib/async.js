// Bound waiting without claiming to stop an underlying WASM call or model transfer.
// Always release timers/listeners, including when the wrapped work settles first.
export function withTimeout(promise, ms, what = 'Operation', signal) {
  return new Promise((resolve, reject) => {
    let timer;
    const cleanup = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); };
    const finish = (fn, value) => { cleanup(); fn(value); };
    const abort = () => {
      const error = new Error(`${what} cancelled`); error.name = 'AbortError';
      finish(reject, error);
    };
    // Subscribe even on an already-aborted signal: consume late rejection of the work.
    Promise.resolve(promise).then((v) => finish(resolve, v), (e) => finish(reject, e));
    if (signal?.aborted) { abort(); return; }
    signal?.addEventListener('abort', abort, { once: true });
    timer = setTimeout(() => finish(reject, new Error(`${what} timed out`)), ms);
  });
}
