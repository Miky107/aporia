import type { TURN_LIMITS } from "@aporia/core/generated";
import type { Clock, ModelRuntime, RunContext } from "@aporia/model-runtime";
import type { Assembler } from "../context/assembler.js";
import type {
  AssessmentSink,
  ContextStore,
  CurriculumReader,
  EventLog,
  FallbackTexts,
  GraphReader,
  MomentStore,
  Scheduler,
  SlowLayerSink,
} from "../domain/types.js";
import type { SafetyScreen } from "../safety/port.js";
import type { OutputGuard } from "../text/output-guard.js";

export type TurnLimits = {
  readonly [K in keyof typeof TURN_LIMITS]: (typeof TURN_LIMITS)[K] extends number
    ? number
    : (typeof TURN_LIMITS)[K];
} & {
  /** Actual model cost (micro-USD) a turn may reach; the next call is refused once it does. Infinity disables it. */
  readonly maxTurnMicroUsd: number;
};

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
  /** Deterministic pre-model screen of the utterance; defaults to the guardrails kit. */
  readonly safety?: SafetyScreen;
  /** Deployment region selecting the crisis resources. Unset means the language's home region, else the generic line. */
  readonly region?: string;
  /** Curriculum position of the thread for `plan.turn`. Absent means no curriculum block, and no read. */
  readonly curriculum?: CurriculumReader;
  /** Where slow-layer code goes after a catalog gap. Absent means the slow-layer job never runs. */
  readonly slowLayers?: SlowLayerSink;
}

export type ResolvedDeps = Required<
  Omit<
    TutorDeps,
    "limits" | "tenancy" | "aiMode" | "assessments" | "region" | "curriculum" | "slowLayers"
  >
> & {
  readonly region?: string;
  readonly curriculum?: CurriculumReader;
  readonly slowLayers?: SlowLayerSink;
  readonly limits: TurnLimits;
  readonly tenancy: RunContext["tenancy"];
  readonly aiMode: RunContext["aiMode"];
  readonly assessments: AssessmentSink | undefined;
};
