import type { TURN_LIMITS } from "@aporia/core/generated";
import type { Clock, ModelRuntime, RunContext } from "@aporia/model-runtime";
import type { Assembler } from "../context/assembler.js";
import type { AssessmentSink, ContextStore, EventLog, FallbackTexts, GraphReader, MomentStore, Scheduler } from "../domain/types.js";
import type { OutputGuard } from "../text/output-guard.js";

export type TurnLimits = { readonly [K in keyof typeof TURN_LIMITS]: (typeof TURN_LIMITS)[K] extends number ? number : (typeof TURN_LIMITS)[K] };

/** Everything the engine touches goes through these ports: no module-level state, nothing reads a wall clock. */
export interface TutorDeps {
  readonly runtime: ModelRuntime;
  readonly events: EventLog;
  readonly moments: MomentStore;
  readonly graph: GraphReader;
  readonly context: ContextStore;
  readonly scheduler: Scheduler;
  readonly clock: Clock;
  readonly newId: () => string;
  readonly tenancy?: RunContext["tenancy"];
  readonly aiMode?: RunContext["aiMode"];
  readonly limits?: Partial<TurnLimits>;
  readonly texts?: FallbackTexts;
  readonly guard?: OutputGuard;
  readonly assembler?: Assembler;
  readonly assessments?: AssessmentSink;
}

export type ResolvedDeps = Required<Omit<TutorDeps, "limits" | "tenancy" | "aiMode" | "assessments">> & {
  readonly limits: TurnLimits;
  readonly tenancy: RunContext["tenancy"];
  readonly aiMode: RunContext["aiMode"];
  readonly assessments: AssessmentSink | undefined;
};
