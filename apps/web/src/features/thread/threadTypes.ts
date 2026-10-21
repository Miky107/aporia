import type { SceneSpec, ThreadMode, ThreadModeSource } from "../session/contracts";
import type { PatchCursor } from "../moments/momentPatches";

/** Server turn outcome (turn.completed.reason). */
export type TurnReason = "done" | "fallback" | "aborted" | "superseded";

/** Why a figure could not be drawn. Shown as neutral copy only; never the server message. */
export type FigureReason = "degraded" | "invalid" | "tutor" | "timeout";

/** Neutral notices attached to a tutor turn. */
export type TurnNote = "safety" | "reviewed" | "fallback";

/** Learning state of a figure, derived from evidence.recorded (map legend). */
export type EvidenceMark = "practiced" | "explained" | "review";

export type FigureStatus = "drawing" | "ready" | "unavailable";

/** A state a figure had before a later turn transformed it in place. */
export interface SpecSnapshot {
  /** The turn that drew this state. */
  readonly turnId: string;
  readonly spec: SceneSpec;
}

export interface LearnerItem {
  readonly kind: "learner";
  readonly id: string;
  readonly text: string;
  /** Figure the message is about; null for a free message. */
  readonly fromMomentId: string | null;
  /** "answer" renders inside the figure card that asked the question. */
  readonly role: "answer" | "message";
}

export interface TutorItem {
  readonly kind: "tutor";
  /** Equals the server turn id. */
  readonly id: string;
  readonly turnId: string;
  readonly text: string;
  readonly figureIds: readonly string[];
  readonly done: boolean;
  readonly reason: TurnReason | null;
  readonly notes: readonly TurnNote[];
  /** Summary of what the tutor recalled from earlier threads (memory.recalled). */
  readonly memory: string | null;
}

export type ThreadItem = LearnerItem | TutorItem;

export interface Figure {
  readonly momentId: string;
  readonly turnId: string;
  readonly figNumber: number;
  readonly title: string;
  readonly spec: SceneSpec;
  /** Patch ordering state; `cursor.applied` is the memoization key for the renderer. */
  readonly cursor: PatchCursor;
  readonly status: FigureStatus;
  readonly reason: FigureReason | null;
  readonly parentMomentId: string | null;
  /** Numeric control values, saved values overridden by this session's changes. */
  readonly params: Readonly<Record<string, number>>;
  readonly pinned: boolean;
  readonly evidence: EvidenceMark | null;
  /** Earlier states, oldest first; absent until a later turn patches the figure. */
  readonly past?: readonly SpecSnapshot[];
  /** The turn that drew the current state; absent while it is still `turnId`. */
  readonly stateTurnId?: string;
  /** The slow layer's sandbox (ADR-029), once `moment.slow_ready` announced it; absent for a catalog-only figure. */
  readonly sandboxRef?: string;
}

/** How Aporia accompanies the thread (ADR-035): a hint the person can correct, never a cage. */
export interface ThreadStance {
  readonly mode: ThreadMode;
  readonly source: ThreadModeSource;
}

/** Everything the thread view shows; persisted per thread id. */
export interface ThreadData {
  /** The learner's first message, used as the thread title. */
  readonly title: string;
  readonly items: readonly ThreadItem[];
  readonly figures: Readonly<Record<string, Figure>>;
  /** Figure ids in creation order. */
  readonly figureOrder: readonly string[];
  /** Highest session event seq applied; the resume cursor after a reload. */
  readonly lastSeq: number | null;
  /** The server's stance for the thread; null or absent until it is read (GET, PATCH or thread.mode_changed). */
  readonly stance?: ThreadStance | null;
}

export interface LearnerInput {
  readonly text: string;
  readonly fromMomentId: string | null;
  readonly role: "answer" | "message";
}
