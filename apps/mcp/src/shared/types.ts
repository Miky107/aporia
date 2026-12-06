// Contract between the MCP server (apps/mcp/src) and the widgets (apps/mcp/widget).
// Shared server/widget wire shapes. Both sides import from here; neither redefines these shapes.

/** Where a piece of data came from. */
export type Provenance = "person" | "measured" | "assumed" | "source" | "computed" | "aporia";

/**
 * Figure lifecycle. `question` and `predicted` both hide whatever answers the open question (the second
 * once a prediction is recorded); `exploring` is the revealed figure, or one without a question.
 */
export type FigureState = "question" | "predicted" | "exploring";

/** Kinds of answer a figure question expects; mirrors `question.expects.kind` of the scene spec. */
export type ExpectsKind =
  "direction" | "value" | "order" | "shape" | "choice_free" | "span_ref" | "form" | "stance";

/**
 * The person's prediction, always recorded from chat with `aporia_record`. `label` is their literal quote; `value` is a
 * number when they gave one, so a spec with a `prediction` param can draw it on the reveal.
 */
export interface Prediction {
  kind: ExpectsKind;
  value: unknown;
  label: string;
  provenance: Extract<Provenance, "person">;
  at: string;
}

/** One step of what the person did on the figure, sent as model context and persisted by `figure_state`. */
export interface TrailStep {
  control: string;
  value: unknown;
  at: string;
}

/** A readout the figure shows; hidden from the model until the figure is revealed. */
export interface Readout {
  key: string;
  label: string;
  value: string | number | boolean;
  unit?: string;
  provenance: Provenance;
}

/** Identity of one saved figure version. */
export interface FigureRef {
  project: string;
  figure: number;
  version: number;
}

/** `aporia_show` → structuredContent. Short and model-visible: no spec, no hidden truth. */
export interface ShowStructured extends FigureRef {
  /** The card this result opened; absent in a read that opens none. */
  card?: string;
  title: string;
  state: FigureState;
  description: string;
  question?: string;
  expects?: ExpectsKind;
  readouts?: Readout[];
  newerVersion?: number;
}

/**
 * The display state of a figure's latest version, kept per figure on the server (decision 003: one live figure, updated in place and kept live by polling): what the agent last asked
 * the figure already on screen to show. `rev` grows by one on every change, so an open view knows when to apply it.
 */
export interface CameraPose {
  readonly quaternion?: readonly [number, number, number, number] | undefined;
  readonly distance?: number | undefined;
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
}
export interface FigureViewState {
  /** Reader-edited quantities whose bound visual tracks yield until the next presentation. */
  readonly parameters?: readonly string[] | undefined;
  readonly selection?: readonly string[] | undefined;
  readonly cameras?: Readonly<Record<string, CameraPose>> | undefined;
}

export interface LiveState {
  /** The card that is live: the newest `aporia_show` of the figure. Earlier cards are history. */
  readonly card?: string;
  readonly presentationRevision?: number;
  readonly transition?: "cut" | "animate";
  readonly rev: number;
  readonly presentation?: string;
  readonly view?: FigureViewState;
  /** Param values the agent asked to show (a narrated tour step). */
  readonly set?: Readonly<Record<string, number>>;
  /** Parts or targets the agent asked to highlight. */
  readonly focus?: readonly string[];
}

/** `aporia_show` → _meta (widget only, never shown to the model). `spec` is a SceneSpec (scene-runtime). */
export interface ShowMeta extends FigureRef {
  /** The figure's live card; in an `aporia_show` result, the card that result opened. */
  card?: string;
  presentationRevision?: number;
  spec: unknown;
  state: FigureState;
  prediction?: Prediction;
  trail: TrailStep[];
  /** Ids of rows, parts or spans added since the previous version, highlighted once. */
  added: string[];
  /** `fullscreen` marks a figure as large: the view offers Expand. It never changes the display mode by itself. */
  display: "inline" | "fullscreen";
  localization: Localization;
  presentation?: string;
  transition?: "cut" | "animate";
  view?: FigureViewState;
  /** Param values the agent asked to show (a narrated tour step); applied over the restored trail. */
  set?: Record<string, number>;
  /** Parts or targets the agent asked to highlight. */
  focus?: string[];
  /** The figure's display revision (LiveState.rev) this state was read at; 0 before any change. */
  rev?: number;
  /** Absolute origin + path the widget loads engine chunks from (e.g. `https://host/assets/`); absent when the inline build is served (stdio). */
  assetsBase?: string;
}

/**
 * App-only `figure_state` input/output. `follow` reads the figure's latest version instead of `version` (a live view);
 * `latest` (with no figure) reads the figure this server last showed or updated, in `project` when given.
 */
export interface ReadoutState {
  readonly presentationRevision?: number | undefined;
  readonly params: Readonly<Record<string, number>>;
  readonly presentation?: string | undefined;
}

export interface FigureStateInput extends FigureRef {
  /** The card asking: only the live card's gestures are recorded and only it follows the latest version. */
  card?: string;
  readoutState?: ReadoutState;
  view?: FigureViewState;
  trail?: TrailStep[];
  readouts?: Readout[];
  follow?: boolean;
}
export type FigureStateResult = ShowMeta &
  Pick<ShowStructured, "title" | "question" | "newerVersion"> & {
    /** True once the figure shows its answer (revealed, or it never had a question). */
    revealed?: boolean;
  };

/** Discovery modes; each has its playbook. */
export type Mode = "learn" | "discover" | "create" | "build" | "diagnose";

/**
 * What happened to a concept in this project: Aporia explained it, the person predicted, explained it in their own
 * words, or answered one in-the-moment check. A plain record, never a level of mastery.
 */
export type ConceptEvent = "explained" | "predicted" | "self-explained" | "checked";

export type NodeKind =
  | "concept"
  | "question"
  | "prediction"
  | "hypothesis"
  | "evidence"
  | "assumption"
  | "decision"
  | "objection"
  | "claim"
  | "source"
  | "figure"
  /** What the person sees going wrong (diagnose); status open or explained. */
  | "symptom"
  /** What a design must do (build); status open, met or unmet. */
  | "requirement"
  /** The person's turn at the gate: declined, hint (Aporia's), progress or stopped. */
  | "attempt";

/**
 * Language policy: every identifier and wire value is English. Text the person reads is written by the model
 * in the person's language; the few strings the code writes itself (chrome, a11y sentences, fallback headers)
 * are keyed English templates (scenes/catalogs.ts); the server ships no translation of them.
 */
export interface Localization {
  /** BCP-47 tag of the person's language (`es-MX`, `pt`, `ja`); drives `Intl` formatting. */
  locale: string;
  /** Model-authored UI translations for the current locale, with English fallback. */
  messages?: Record<string, string>;
}

export type ProjectView = "map" | "hypotheses" | "claims" | "decisions" | "objections";

/** Tool and resource names, shared so both sides agree. */
export const TOOL = {
  begin: "aporia_begin",
  asset: "aporia_asset",
  guide: "aporia_guide",
  show: "aporia_show",
  preview: "aporia_preview",
  update: "aporia_update",
  record: "aporia_record",
  project: "aporia_project",
  recall: "aporia_recall",
  figureState: "figure_state",
  viewLog: "view_log",
} as const;

export const RESOURCE = {
  // A widget resource URI is a cache key in MCP Apps hosts. Bump the version whenever the document changes.
  figure: "ui://aporia/figure/v3.html",
} as const;

/** Prefix of the engine chunk resources (`ui://aporia/assets/<file>`): the server registers them, the widget reads them. */
export const ASSET_URI_PREFIX = "ui://aporia/assets/";
