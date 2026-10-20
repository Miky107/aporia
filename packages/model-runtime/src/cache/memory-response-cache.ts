import type { CachedResponse, ResponseCache } from "../ports/stores.js";
import { Lru } from "./lru.js";

export function createMemoryResponseCache(capacity = 256): ResponseCache {
  const lru = new Lru<string, CachedResponse>(capacity);
  return {
    get: (hash) => Promise.resolve(lru.get(hash)),
    set: (hash, response) => {
      lru.set(hash, response);
      return Promise.resolve();
    },
  };
}
