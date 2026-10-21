import type { Sha256Hex } from "../domain/ids.js";
import type { ResponseKey } from "../ports/stores.js";
import { hashOf } from "../registry/hash.js";

/** Stable digest of a response key: the storage key of every response cache. */
export const responseKeyDigest = (key: ResponseKey): Sha256Hex =>
  hashOf([key.taskId, key.promptVersion, key.templateHash, key.requestHash, key.model]);
