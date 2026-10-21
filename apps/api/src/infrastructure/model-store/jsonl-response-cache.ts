import { responseKeyDigest, type CachedResponse, type ResponseCache } from "@aporia/model-runtime";
import { z } from "zod";
import { createJsonlLog } from "./jsonl-log.js";

const isCachedResponse = (v: unknown): v is CachedResponse =>
  typeof v === "object" && v !== null && "output" in v && "events" in v && Array.isArray(v.events);

/** One line of the cache file: the digest of the key, then the response it answers. */
const CacheRecord = z.object({
  digest: z.string(),
  response: z.custom<CachedResponse>(isCachedResponse),
});

/**
 * Response cache kept in a JSON Lines file and loaded into memory on first use. Only deterministic keys are kept:
 * a sampled request is answered fresh every time. Later lines win, so a replaced response survives a restart.
 */
export function createJsonlResponseCache(path: string): ResponseCache {
  const log = createJsonlLog(path, (raw) => {
    const parsed = CacheRecord.safeParse(raw);
    return parsed.success ? parsed.data : undefined;
  });
  let entries: Promise<Map<string, CachedResponse>> | undefined;
  const loaded = (): Promise<Map<string, CachedResponse>> => {
    entries ??= log
      .readAll()
      .then((records) => new Map(records.map((r) => [r.digest, r.response])));
    return entries;
  };
  return {
    get: async (key) => (await loaded()).get(responseKeyDigest(key)),
    set: async (key, response) => {
      if (!key.deterministic) return;
      const digest = responseKeyDigest(key);
      (await loaded()).set(digest, response);
      await log.append({ digest, response });
    },
  };
}
