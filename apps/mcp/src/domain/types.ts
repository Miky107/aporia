// Shapes of the project files under APORIA_HOME. The widget-facing views live in shared/types.ts.
import type {
  ConceptEvent,
  ExpectsKind,
  FigureState,
  LiveState,
  Mode,
  NodeKind,
  Prediction,
  Provenance,
  Readout,
  ReadoutState,
  TrailStep,
} from "../shared/types.js";

export type { ConceptEvent, Mode };

/** The mode names as a literal tuple, so the tool schemas can validate them; MODES is the same list typed for domain code. */
export const MODE_NAMES = ["learn", "discover", "create", "build", "diagnose"] as const;
export const MODES: readonly Mode[] = MODE_NAMES;

export const CONCEPT_EVENTS = [
  "explained",
  "predicted",
  "self-explained",
  "checked",
] as const satisfies readonly ConceptEvent[];

export type EvidenceType = "interpret" | "solve" | "justify" | "transfer";
export const EVIDENCE_TYPES = [
  "interpret",
  "solve",
  "justify",
  "transfer",
] as const satisfies readonly EvidenceType[];

/**
 * How sure the person said they were of a prediction, in their words: low, medium or high. Three words, not a number,
 * so it cannot be summed or trended into a score; it is evidence on the event and nothing reads it as a level.
 */
export const CONFIDENCES = ["low", "medium", "high"] as const;
export type Confidence = (typeof CONFIDENCES)[number];

/**
 * What kind of error a failed prediction or wrong answer was: a slip (knew it, mis-executed), a blank (nothing to
 * retrieve), the wrong tool (a real idea applied where it does not fit) or a misconception (a wrong model). Only the
 * last two say something about what the person believes, so only they leave an open misconception.
 */
export const ERROR_KINDS = ["slip", "blank", "wrong_tool", "misconception"] as const;
export type ErrorKind = (typeof ERROR_KINDS)[number];
export const LEAVES_MISCONCEPTION: readonly ErrorKind[] = ["wrong_tool", "misconception"];

export const NODE_KINDS = [
  "concept",
  "question",
  "prediction",
  "hypothesis",
  "evidence",
  "assumption",
  "decision",
  "objection",
  "claim",
  "source",
  "figure",
  "symptom",
  "requirement",
  "attempt",
] as const satisfies readonly NodeKind[];

export const PROVENANCES = [
  "person",
  "measured",
  "assumed",
  "source",
  "computed",
  "aporia",
] as const satisfies readonly Provenance[];

/** One node of the project graph. Never rewritten: a correction is a new node and the old one gets `supersededBy`. */
export interface StoredNode {
  readonly id: string;
  readonly kind: NodeKind;
  readonly text: string;
  readonly quote?: string;
  readonly provenance: Provenance;
  readonly status?: string;
  readonly concept?: string;
  readonly figure?: number;
  readonly evidenceType?: EvidenceType;
  readonly assistance?: Assistance;
  readonly limitations?: string;
  /** For a prediction: the confidence the person stated, when they stated one. */
  readonly confidence?: Confidence;
  /** For a failed prediction or a wrong answer: what kind of error it was, when it was named. */
  readonly errorKind?: ErrorKind;
  readonly createdAt: string;
  readonly supersededBy?: string;
}

export interface Edge {
  readonly from: string;
  readonly to: string;
}

export interface Misconception {
  readonly id: string;
  readonly text: string;
  readonly quote?: string;
  readonly open: boolean;
  readonly openedAt: string;
  readonly closedAt?: string;
}

export type Assistance = "independent" | "guided" | "worked" | "unknown";

export interface ConceptEvidence {
  readonly type: EvidenceType;
  readonly node: string;
  readonly at: string;
  readonly assistance?: Assistance;
  readonly limitations?: string;
}

/** One thing that happened to a concept in this project, with the record that shows it. */
export interface ConceptHappening {
  readonly event: ConceptEvent;
  readonly at: string;
  /** Id of the node that records it: the evidence a statement about the person must cite. */
  readonly node?: string;
  readonly quote?: string;
  /** For a prediction: the confidence the person stated; evidence on the event, never a level. */
  readonly confidence?: Confidence;
}

/**
 * A concept and what happened to it here: no level, no schedule, no person-wide profile. Project files written by
 * older versions may still carry status, reviewStep, dueAt or lastEvidenceAt; they are kept on disk and never read.
 */
export interface Concept {
  readonly id: string;
  readonly key: string;
  readonly title: string;
  readonly quote?: string;
  readonly figure?: number;
  readonly misconceptions: readonly Misconception[];
  readonly evidence: readonly ConceptEvidence[];
  readonly events: readonly ConceptHappening[];
}

export interface FigureEntry {
  readonly figure: number;
  readonly title: string;
  readonly latest: number;
  readonly state: FigureState;
  readonly library?: string;
  /** What the agent last asked the figure on screen to show (aporia_update, decision 003: one live figure, updated in place and kept live by polling); kept across versions. */
  readonly live?: LiveState;
  /** Conversational relevance, separate from prediction/reveal state. */
  readonly activity?: "active" | "deferred" | "closed";
}

/** A cross-project link the person confirmed for one concept key. */
export interface Bridge {
  readonly concept: string;
  readonly project: string;
  readonly confirmedAt: string;
}

/** The person's language, stored once per project. */
export interface ProjectLocalization {
  readonly locale: string;
  /** Model-authored translations keyed by the English catalogs' stable message names. */
  readonly messages?: Readonly<Record<string, string>>;
}

/** One entry of the mode timeline: the mode the work moved to, when, why, and the person's words that moved it. */
export interface ModeChange {
  /** A new reopen may provisionally infer a switch before its quoted intent is recorded. */
  readonly provisional?: boolean;
  readonly mode: Mode;
  /** The mode before; absent on the first entry. */
  readonly from?: Mode;
  readonly at: string;
  readonly reason: string;
  readonly quote?: string;
  /** project.seq when the change happened: ids allocated after it belong to this mode. */
  readonly seq: number;
  /** Record-batch count when the change happened (legacy field name). */
  readonly turn: number;
}

/** An authored continuation summary, never learner evidence or a fixed lesson script. */
export interface Continuation {
  readonly focus: string;
  readonly outcome?: string | undefined;
  readonly gap?: string | undefined;
  readonly returnTo?: string | undefined;
  readonly next?: string | undefined;
  readonly figure?: number;
  readonly relation?: string | undefined;
  readonly updatedAt: string;
}

export interface ProjectFile {
  readonly assets?: readonly { readonly hash: string; readonly bytes: number }[];
  readonly schemaVersion: 1;
  readonly slug: string;
  readonly title: string;
  readonly mode: Mode;
  readonly goal: string;
  readonly localization: ProjectLocalization;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly nodes: readonly StoredNode[];
  readonly edges: readonly Edge[];
  readonly concepts: readonly Concept[];
  readonly figures: readonly FigureEntry[];
  readonly bridges: readonly Bridge[];
  readonly seq: number;
  readonly continuation?: Continuation;
  readonly activeFigure?: number | null;
  /** The mode timeline, oldest first; absent in projects older than it (their whole history is `mode`). */
  readonly modeHistory?: readonly ModeChange[];
  /** aporia_record batches so far; this is not elapsed conversation turns. */
  readonly turns?: number;
  /** The record turn in which the person stopped; nudges and checks stay quiet while it is current. */
  readonly stoppedTurn?: number;
}

/** figures/fig-N/vM.json: everything needed to reopen a version identically. */
export interface FigureVersion {
  readonly readoutState?: ReadoutState | undefined;
  /** Authored inspection report tied to the normalized spec and locale. */
  readonly review?: {
    readonly draftHash: string;
    readonly inference: string;
    readonly evidence: readonly string[];
    readonly limitations?: string | undefined;
    readonly at: string;
  };
  /** Final display snapshot for reopening this version without replay. */
  readonly live?: LiveState;
  readonly figure: number;
  readonly version: number;
  readonly title: string;
  readonly spec: unknown;
  readonly library?: string;
  readonly createdAt: string;
  readonly question?: string;
  readonly expects?: ExpectsKind;
  readonly prediction?: Prediction;
  readonly revealed: boolean;
  readonly trail: readonly TrailStep[];
  readonly readouts: readonly Readout[];
  readonly added: readonly string[];
  readonly display: "inline" | "fullscreen";
}
