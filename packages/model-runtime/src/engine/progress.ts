import type { RuntimeError } from "../domain/errors.js";
import type { ModelId } from "../domain/ids.js";
import type { StructuredStrategy } from "../domain/request.js";
import type { AttemptRecord } from "../domain/result.js";
import { addUsage, ZERO_USAGE, type Usage } from "../domain/usage.js";

export interface LastModel {
  readonly modelId: ModelId;
  readonly adapter: string;
  readonly strategy: StructuredStrategy | "text";
  readonly requestHash: string;
  readonly modelVersion?: string;
}

/** Mutable accumulator for one invocation; the only mutable state of the engine besides attempt state. */
export interface Progress {
  readonly startedAt: number;
  readonly attempts: AttemptRecord[];
  readonly causes: RuntimeError[];
  readonly trimmed: Set<string>;
  usage: Usage;
  costMicroUsd: number;
  repairsLeft: number;
  firstTokenMs: number | undefined;
  degraded: boolean;
  budgetBlocked: boolean;
  candidatesSeen: number;
  last: LastModel | undefined;
}

export const newProgress = (startedAt: number, repairsLeft: number): Progress => ({
  startedAt,
  attempts: [],
  causes: [],
  trimmed: new Set(),
  usage: ZERO_USAGE,
  costMicroUsd: 0,
  repairsLeft,
  firstTokenMs: undefined,
  degraded: false,
  budgetBlocked: false,
  candidatesSeen: 0,
  last: undefined,
});

export function addAttempt(p: Progress, record: AttemptRecord): void {
  p.attempts.push(record);
  p.usage = addUsage(p.usage, record.usage);
  p.costMicroUsd += record.costMicroUsd;
}
