import type {
  Interpretation,
  Moment,
  PlannerExcerpt,
  SessionEvent,
  ThreadSummary,
  TurnPlan,
  Utterance,
} from "@aporia/core/generated";

export type Move = TurnPlan["move"];
/** Engine move universe: the nine planner moves plus the two engine-only ones (MOVE_FILTERS reference `explain`). */
export type EngineMove = Move | "explain" | "clarify";
export type Autonomy = "guided" | "assisted" | "independent";
export type Modality = Utterance["modality"];
export type EpistemicType = NonNullable<TurnPlan["epistemicType"]>;

/** A session-stream event before the event log stamps `schemaVersion`, `seq` and `ts`. */
export type Draft<E extends SessionEvent = SessionEvent> = E extends unknown
  ? { readonly event: E["event"]; readonly data: Omit<E["data"], "schemaVersion" | "seq" | "ts"> }
  : never;
export type SessionEventDraft = Draft;

export interface TurnInput {
  readonly sessionId: string;
  readonly threadId: string;
  readonly turnId: string;
  readonly utterance: Utterance;
  /** Moment the learner is looking at (focus mode), if any. */
  readonly anchorMomentId?: string | undefined;
}

export type TurnResult =
  | {
      readonly status: "done" | "fallback";
      readonly move: EngineMove | "none";
      readonly momentId: string | null;
      readonly calls: number;
      readonly degraded: boolean;
    }
  | { readonly status: "aborted" | "superseded"; readonly calls: number };

/** Receives events after the event log stamped them; apps/api fans them out to SSE. */
export interface TutorSink {
  emit(event: SessionEvent): void | Promise<void>;
}

/** Port consumed by apps/api (R-07 §7). */
export interface Tutor {
  runTurn(input: TurnInput, sink: TutorSink, signal: AbortSignal): Promise<TurnResult>;
}

export interface TurnLine {
  readonly role: "learner" | "tutor";
  readonly text: string;
}

export interface LearnerProfile {
  readonly autonomy: Autonomy;
  readonly level: string;
  readonly excerpt: string;
}

/** Bounded, incrementally maintained thread projection: assembling it never scans the history. */
export interface ThreadState {
  readonly threadId: string;
  readonly mode: string;
  readonly domain: string;
  readonly epistemicType?: EpistemicType | undefined;
  readonly objective?: string | undefined;
  readonly lang: string;
  readonly summary?: ThreadSummary | undefined;
  readonly recent: readonly TurnLine[];
  readonly turnCount: number;
  readonly turnsSinceSummary: number;
  readonly learner: LearnerProfile;
  readonly previousMove?: EngineMove | undefined;
  readonly previousInterpretation?: Interpretation | undefined;
  readonly ladderRung: number;
  readonly stuckCounter: number;
  readonly clarifications: number;
  readonly hasResponse: boolean;
  readonly pendingQuestion: boolean;
  readonly activeMomentId?: string | undefined;
  readonly memoryRecalled?: string | undefined;
  readonly recentEventIds: readonly string[];
}

/** What the engine writes back after a turn (and when the async jobs finish). */
export type ContextEvent =
  | {
      readonly kind: "turn";
      readonly turnId: string;
      readonly learnerText: string;
      /** The learner's language tag for this turn; the thread keeps its previous one when absent. */
      readonly lang?: string | undefined;
      readonly tutorText: string;
      readonly move: EngineMove | "none";
      readonly interpretation?: Interpretation | undefined;
      readonly activeMomentId?: string | undefined;
      readonly hasResponse: boolean;
      readonly pendingQuestion: boolean;
      readonly ladderRung: number;
      readonly stuckCounter: number;
      readonly clarified: boolean;
      readonly epistemicType?: EpistemicType | undefined;
    }
  | { readonly kind: "summary"; readonly summary: ThreadSummary }
  | { readonly kind: "learner"; readonly learner: Partial<LearnerProfile> };

export interface MomentStore {
  get(id: string): Promise<Moment | undefined>;
  put(moment: Moment): Promise<void>;
  nextFigNumber(threadId: string): Promise<number>;
}

export interface GraphReader {
  excerpt(threadId: string): Promise<PlannerExcerpt>;
}

export interface EventLog {
  /** Assigns `seq` (monotonic per session), `ts` and `schemaVersion`; returns the stamped event. */
  append(sessionId: string, draft: SessionEventDraft): Promise<SessionEvent>;
}

export interface ContextStore {
  load(threadId: string): Promise<ThreadState>;
  record(threadId: string, event: ContextEvent): Promise<ThreadState>;
}

export interface Job {
  readonly name: string;
  run(signal: AbortSignal): Promise<void>;
}

/** Off-critical-path work (summarize.thread, assess.justification). */
export interface Scheduler {
  submit(job: Job): void;
  /** Resolves when every submitted job finished (tests, graceful shutdown). */
  idle(): Promise<void>;
}

export interface FallbackTexts {
  /** Deterministic Socratic question used when no model produced text. Never a figure template. */
  socratic(lang: string, span?: string): string;
  /** Sentence replacing an unresolvable `[[fig]]` marker. */
  noFigure(lang: string): string;
  /** Crisis text after a self-harm signal: a trusted adult, crisis services and the region's resources. Never generated. */
  crisis(lang: string, region?: string): string;
  /** Short line returning the learner to the lesson after a harmful request. Never generated. */
  redirect(lang: string): string;
}

/** Receives the result of `assess.justification` (evidence recording is a later wave). */
export interface AssessmentSink {
  record(entry: { readonly threadId: string; readonly turnId: string; readonly assessment: unknown }): void | Promise<void>;
}
