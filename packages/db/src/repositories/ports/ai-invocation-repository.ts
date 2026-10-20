export type InvocationOutcome = "ok" | "error" | "timeout" | "refused" | "cached" | "fallback";

export interface NewInvocation {
  readonly sessionId: string | null;
  readonly eventId: string | null;
  readonly taskId: string;
  readonly promptId: string;
  readonly promptVersion: number;
  readonly templateHash: string;
  readonly provider: string;
  readonly modelId: string;
  readonly modelVersion: string | null;
  readonly inputHash: string;
  readonly requestHash: string;
  readonly outputHash: string | null;
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly cachedTokens: number | null;
  readonly costMicroUsd: number | null;
  readonly latencyMs: number | null;
  readonly outcome: InvocationOutcome;
  readonly errorCode: string | null;
}

export interface Invocation extends NewInvocation {
  readonly id: string;
  readonly learnerId: string;
  readonly createdAt: Date;
}

// Metadata of model calls only; prompts and completions are never stored (hashes instead).
export interface AiInvocationRepository {
  record(learnerId: string, input: NewInvocation): Promise<Invocation>;
  // Newest first, optionally older than `before`; limit capped at LIMITS.listPage.
  listRecent(learnerId: string, limit: number, before?: Date): Promise<Invocation[]>;
}
