import type { Erasure } from "@aporia/core/generated";
import type { ErasureRecord } from "../../ports/erasure-store.js";

/**
 * The wire shape of an erasure (ErasureSchema). `threadId` appears only on a thread erasure that still names its thread;
 * completion clears it with the owner.
 */
export function toErasure(record: ErasureRecord): Erasure {
  return {
    id: record.id,
    scope: record.scope,
    ...(record.scope === "thread" && record.targetId !== null ? { threadId: record.targetId } : {}),
    status: record.status,
    requestedAt: record.requestedAt.toISOString(),
    graceUntil: record.graceUntil.toISOString(),
    completedAt: record.completedAt === null ? null : record.completedAt.toISOString(),
  };
}
