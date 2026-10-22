// Contract between the MCP server (apps/mcp/src) and the widgets (apps/mcp/widget).
// Source of truth: docs/DESIGN.md §3–§5 and docs/UX.md §4–§6. Both sides import from here; neither redefines these shapes.

/** Where a piece of data came from (docs/DESIGN.md §5). Rendered as a small seal, never as a colour. */
export type Provenance =
  "person" | "person-figure" | "measured" | "assumed" | "source" | "computed" | "aporia";

/** Figure lifecycle (docs/UX.md §4). `question` hides whatever answers the open question. */
export type FigureState = "question" | "predicted" | "exploring";

/** Kinds of answer a figure question expects; mirrors `question.expects.kind` of the scene spec. */
export type ExpectsKind =
  "direction" | "value" | "order" | "shape" | "choice_free" | "span_ref" | "form" | "stance";

/** A prediction made on the figure (Commit) or recorded from chat. `label` is the literal wording shown back to the person. */
export interface Prediction {
  kind: ExpectsKind;
  value: unknown;
  label: string;
  provenance: Extract<Provenance, "person" | "person-figure">;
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
  title: string;
  state: FigureState;
  description: string;
  question?: string;
  expects?: ExpectsKind;
  readouts?: Readout[];
  newerVersion?: number;
}

/** `aporia_show` → _meta (widget only, never shown to the model). `spec` is a SceneSpec (scene-runtime). */
export interface ShowMeta extends FigureRef {
  spec: unknown;
  state: FigureState;
  prediction?: Prediction;
  trail: TrailStep[];
  /** Ids of rows, parts or spans added since the previous version, highlighted once. */
  added: string[];
  display: "inline" | "fullscreen";
  localization: Localization;
  /** Absolute origin + path the widget loads engine chunks from (e.g. `https://host/assets/`); absent when the inline build is served (stdio). */
  assetsBase?: string;
}

/** App-only `figure_commit` input/output. */
export interface FigureCommitInput extends FigureRef {
  prediction: Omit<Prediction, "provenance" | "at">;
}
export interface FigureCommitResult {
  revealed: true;
  truth: unknown;
}

/** App-only `figure_state` input/output. */
export interface FigureStateInput extends FigureRef {
  trail?: TrailStep[];
  readouts?: Readout[];
}
export type FigureStateResult = ShowMeta &
  Pick<ShowStructured, "title" | "question" | "newerVersion">;

/** Discovery modes; each has its playbook (docs/MODES.md §4). */
export type Mode = "learn" | "discover" | "create" | "build" | "diagnose";

/** Concept states, ordered (docs/DESIGN.md §5). No percentages. */
export type ConceptStatus = "seen" | "practiced" | "explained" | "consolidated";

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
  | "figure";

export interface ProjectNodeView {
  id: string;
  kind: NodeKind;
  text: string;
  quote?: string;
  provenance: Provenance;
  status?: string;
  figure?: number;
  createdAt: string;
}

export type CoverageMark = "introduced" | "practiced" | "demonstrated" | "reviewed";

/**
 * Language policy: every identifier and wire value is English. Text the person reads is written by the model
 * in the person's language; the few strings the code writes itself (chrome, a11y sentences, fallback headers)
 * are keyed English templates that the model translates once per project into `messages`.
 */
export interface Localization {
  /** BCP-47 tag of the person's language (`es-MX`, `pt`, `ja`); drives `Intl` formatting. */
  locale: string;
  /** Model-authored translations by message key, merged over the English catalogs; absent for English. */
  messages?: Record<string, string>;
}

export type ProjectView = "map" | "hypotheses" | "claims" | "decisions" | "objections" | "coverage";

/** App-only `project_get` result; also `aporia_project` structuredContent (without `nodes` bodies trimmed). */
export interface ProjectSnapshot {
  project: string;
  title: string;
  mode: Mode;
  localization: Localization;
  goal: string;
  concepts: {
    id: string;
    key: string;
    title: string;
    status: ConceptStatus;
    quote?: string;
    figure?: number;
    dueAt?: string;
  }[];
  nodes: ProjectNodeView[];
  figures: { figure: number; version: number; title: string; state: FigureState }[];
  nextReview?: { concept: string; dueAt: string };
  coverage?: { section: string; marks: CoverageMark[] }[];
  view: ProjectView;
}

/** Tool and resource names, shared so both sides agree. */
export const TOOL = {
  begin: "aporia_begin",
  guide: "aporia_guide",
  show: "aporia_show",
  record: "aporia_record",
  project: "aporia_project",
  recall: "aporia_recall",
  figureCommit: "figure_commit",
  figureState: "figure_state",
  projectGet: "project_get",
} as const;

export const RESOURCE = {
  figure: "ui://aporia/figure",
  project: "ui://aporia/project",
} as const;

/** Prefix of the engine chunk resources (`ui://aporia/assets/<file>`): the server registers them, the widget reads them. */
export const ASSET_URI_PREFIX = "ui://aporia/assets/";
