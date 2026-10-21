import { createMemoryLedger, type CostLedger, type LedgerEntry } from "@aporia/model-runtime";
import { z } from "zod";
import { createJsonlLog } from "./jsonl-log.js";

const EntryRecord = z.object({
  invocationId: z.string(),
  sessionId: z.string(),
  attemptN: z.number().int(),
  modelId: z.string(),
  usage: z.object({
    input: z.object({ noCache: z.number(), cacheRead: z.number(), cacheWrite: z.number() }),
    output: z.object({ visible: z.number(), reasoning: z.number() }),
  }),
  costMicroUsd: z.number().int().nonnegative(),
});

/**
 * Spend ledger kept in a JSON Lines file. Each record is replayed through the memory ledger on first use, so the
 * per-session totals after a restart equal the totals before it, including replaced rows.
 */
export function createJsonlLedger(path: string): CostLedger {
  const log = createJsonlLog<LedgerEntry>(path, (raw) => {
    const parsed = EntryRecord.safeParse(raw);
    return parsed.success ? parsed.data : undefined;
  });
  const memory = createMemoryLedger();
  let replayed: Promise<void> | undefined;
  const ready = (): Promise<void> => {
    replayed ??= log.readAll().then(async (rows) => {
      for (const row of rows) await memory.record(row);
    });
    return replayed;
  };
  return {
    record: async (entry) => {
      await ready();
      await memory.record(entry);
      await log.append(entry);
    },
    spentMicroUsd: async (sessionId) => {
      await ready();
      return memory.spentMicroUsd(sessionId);
    },
  };
}
