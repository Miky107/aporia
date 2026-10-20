import type { InvocationStore, StoredInvocation } from "../ports/stores.js";

export interface MemoryInvocationStore extends InvocationStore {
  readonly all: () => readonly StoredInvocation[];
}

/** Only successful invocations are reusable (idempotency and `recorded` replay). */
export function createMemoryInvocationStore(): MemoryInvocationStore {
  const byKey = new Map<string, StoredInvocation>();
  const byInput = new Map<string, StoredInvocation>();
  const rows: StoredInvocation[] = [];
  return {
    findByIdempotencyKey: (key) => Promise.resolve(byKey.get(key)),
    findByInputHash: (hash) => Promise.resolve(byInput.get(hash)),
    save: (entry) => {
      rows.push(entry);
      byKey.set(entry.record.idempotencyKey, entry);
      byInput.set(entry.record.inputHash, entry);
      return Promise.resolve();
    },
    all: () => rows,
  };
}
