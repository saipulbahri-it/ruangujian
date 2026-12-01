/**
 * AbortController is supported by our browser baseline, but AbortSignal.any()
 * only arrived in Safari 17.4. Keep cancellation and deadlines without relying
 * on either static AbortSignal helper. Dispose after consuming the body too.
 */
export function requestAbort(
  signals: (AbortSignal | undefined)[] = [],
  timeoutMs?: number,
) {
  const controller = new AbortController();
  const listeners: { signal: AbortSignal; listener: () => void }[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const dispose = () => {
    if (timer !== undefined) clearTimeout(timer);
    for (const { signal, listener } of listeners)
      signal.removeEventListener("abort", listener);
    listeners.length = 0;
  };
  const abort = (reason: unknown) => {
    controller.abort(reason);
    dispose();
  };
  for (const signal of signals) {
    if (!signal) continue;
    if (signal.aborted) {
      abort(signal.reason);
      break;
    }
    const listener = () => abort(signal.reason);
    signal.addEventListener("abort", listener, { once: true });
    listeners.push({ signal, listener });
  }
  if (!controller.signal.aborted && timeoutMs !== undefined)
    timer = setTimeout(
      () => abort(new DOMException("Permintaan melewati batas waktu.", "TimeoutError")),
      timeoutMs,
    );
  return { signal: controller.signal, dispose };
}
