/**
 * An async stream of exactly one chunk. `produce` runs on the first read, not when the stream is created, so a chunk
 * that depends on later state (the manifest counts) is built when the writer reaches it.
 */
export function oneChunk(produce: () => Uint8Array): AsyncIterable<Uint8Array> {
  return {
    [Symbol.asyncIterator]() {
      let pending = true;
      return {
        next(): Promise<IteratorResult<Uint8Array>> {
          if (!pending) return Promise.resolve({ done: true as const, value: undefined });
          pending = false;
          return Promise.resolve({ done: false as const, value: produce() });
        },
      };
    },
  };
}
