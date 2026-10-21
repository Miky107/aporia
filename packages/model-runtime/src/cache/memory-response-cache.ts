import type { CachedResponse, ResponseCache } from "../ports/stores.js";
import { responseKeyDigest } from "./key.js";
import { Lru } from "./lru.js";

export function createMemoryResponseCache(capacity = 256): ResponseCache {
  const lru = new Lru<string, CachedResponse>(capacity);
  return {
    get: (key) => Promise.resolve(lru.get(responseKeyDigest(key))),
    set: (key, response) => {
      lru.set(responseKeyDigest(key), response);
      return Promise.resolve();
    },
  };
}
