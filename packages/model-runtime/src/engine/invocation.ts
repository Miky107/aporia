import type { BudgetView, RunContext } from "../domain/context.js";
import type { PromptContract } from "../domain/contract.js";
import type { TaskOutput } from "../registry/tasks.js";
import type { RuntimeSpan } from "../ports/tracer.js";
import type { ClosedValue } from "../output/incremental-json.js";
import type { Deadline } from "./deadline.js";
import type { RecordInput } from "./finalize.js";
import type { Progress } from "./progress.js";
import type { RequestSource } from "./request-builder.js";
import type { InvocationKeys, ResolvedDeps } from "./types.js";

/** Everything the per-model loop needs for one `stream()` call. */
export interface Invocation<O> {
  readonly deps: ResolvedDeps;
  readonly contract: PromptContract;
  readonly output: TaskOutput<O>;
  readonly source: RequestSource;
  readonly ctx: RunContext;
  /** The session's limit with the cost already spent before this invocation started (ledger, read once). */
  readonly budget: BudgetView;
  readonly keys: InvocationKeys;
  readonly deadline: Deadline;
  readonly span: RuntimeSpan;
  readonly progress: Progress;
  readonly validatePartial: (c: ClosedValue) => boolean;
}

export const recordInput = <O>(
  inv: Invocation<O>,
  cached: boolean,
  output?: unknown,
): RecordInput => ({
  keys: inv.keys,
  contract: inv.contract,
  ctx: inv.ctx,
  progress: inv.progress,
  now: inv.deps.clock.now(),
  cached,
  ...(output === undefined ? {} : { output }),
});
