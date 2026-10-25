/** Stop waiting without turning a late resource rejection into an unhandled promise. */
export function waitForResource<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    void promise.catch(() => {});
    return Promise.reject(abortReason(signal));
  }
  return new Promise((resolve, reject) => {
    const abort = (): void => {
      signal.removeEventListener("abort", abort);
      reject(abortReason(signal));
    };
    signal.addEventListener("abort", abort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", abort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", abort);
        reject(resourceError(error));
      },
    );
  });
}
function abortReason(signal: AbortSignal): Error {
  return resourceError(
    signal.reason ?? new DOMException("Figure preparation cancelled", "AbortError"),
  );
}
function resourceError(reason: unknown): Error {
  return reason instanceof Error ? reason : new Error(String(reason));
}
