import { currentReportedReadouts } from "./readout-state.js";
import type { FigureViewState } from "../shared/types.js";
// The figure as the tools show it: the short text the model reads, the structured summary, and the widget's ShowMeta.
// Until the figure is revealed the model never sees a reading, and the widget gets the withheld spec.
// Once revealed, the text names the prediction and the truth it was checked against, so a text-only person gets the answer.
import { figureEntry, stateOf } from "../domain/figures.js";
import type { FigureVersion, ProjectFile } from "../domain/types.js";
import {
  describeSpec,
  eventLabelsOf,
  questionOf,
  readoutsOf,
  truthOf,
  withheldSpec,
  type ProbeTruth,
  type Truth,
} from "../scenes/truth.js";
import type {
  ExpectsKind,
  FigureState,
  Readout,
  ShowMeta,
  ShowStructured,
} from "../shared/types.js";
import {
  type ToolDeps,
  type ToolResult,
  localizationOf,
  textOptionsOf,
  textResult,
} from "./context.js";

/** The display state one call asks the view for (aporia_show set and focus); never saved with the version. */
export interface Shown {
  readonly presentationRevision?: number;
  readonly transition?: "cut" | "animate";
  readonly presentation?: string;
  readonly view?: FigureViewState;
  readonly set?: Readonly<Record<string, number>>;
  readonly focus?: readonly string[];
}

export interface FigureView {
  readonly text: string;
  readonly structured: ShowStructured;
  readonly meta: ShowMeta;
}

/** What the person may see of a version right now. `truth` holds the reveal's sentences and is empty before the reveal. */
interface Look {
  readonly state: FigureState;
  readonly description: string;
  readonly readouts: Readout[] | undefined;
  readonly truth: readonly string[];
}

/** What each kind of answer asks for, in plain words: the expected-answer hint the model gives the person. */
const EXPECTED_ANSWER: Record<ExpectsKind, string> = {
  value: "a number, marked on the axis or line",
  direction: "up, down or same",
  order: "the items in order",
  shape: "the shape, drawn",
  choice_free: "one option or element, picked",
  span_ref: "the part of the text or code, marked",
  form: "the form, written in the person's own words",
  stance: "the person's position, in their own words",
};

const readingLine = (r: Readout): string =>
  `${r.label} = ${String(r.value)}${r.unit === undefined ? "" : ` ${r.unit}`}`;

/** The expected-answer hint of a question, or nothing when the question names no kind of answer. */
const hintOf = (expects: ExpectsKind | undefined): string =>
  expects === undefined ? "" : ` Expected answer: ${EXPECTED_ANSWER[expects]}.`;

/** The probe as one sentence: what moving its parameter did to the readout. Nothing when the probe has no computed values. */
function probeLine(probe: ProbeTruth, readouts: readonly Readout[]): string | undefined {
  if (probe.before === undefined || probe.after === undefined || probe.direction === undefined)
    return undefined;
  const label = readouts.find((r) => r.key === probe.readout)?.label ?? probe.readout;
  const move = `moving ${probe.param} from ${String(probe.from)} to ${String(probe.to)}`;
  const effect =
    probe.direction === "same"
      ? `leaves ${label} at ${String(probe.before)}`
      : `${probe.direction === "up" ? "raises" : "lowers"} ${label} from ${String(probe.before)} to ${String(probe.after)}`;
  return `Truth: ${move} ${effect}.`;
}

/** The truth sentences of a revealed figure: the probe's effect, then the true order named by the events' labels. */
function truthLinesOf(spec: unknown, truth: Truth): string[] {
  const probe = truth.probe === undefined ? undefined : probeLine(truth.probe, truth.readouts);
  const labels = eventLabelsOf(spec);
  const order =
    truth.order === undefined
      ? undefined
      : `True order: ${truth.order.map((id) => labels.get(id) ?? id).join(", ")}.`;
  return [probe, order].filter((line): line is string => line !== undefined);
}

/** The question and what it expects; they are asked only before the reveal. */
function askedOf(
  version: FigureVersion,
  state: FigureState,
): Pick<ShowStructured, "question" | "expects"> {
  if (state !== "question") return {};
  const asked = questionOf(version.spec);
  const question = version.question ?? asked?.text;
  const expects = version.expects ?? asked?.expects;
  return {
    ...(question === undefined ? {} : { question }),
    ...(expects === undefined ? {} : { expects }),
  };
}

/** The text as one sentence: a full stop is added unless the text already ends one (a prediction label often does). */
const sentence = (text: string): string => (/[.!?…]$/.test(text) ? text : `${text}.`);

/** The status line: the open question with its expected answer, the committed prediction, or the reveal with the prediction. */
function statusOf(version: FigureVersion, look: Look): string {
  if (look.state === "question") {
    const { question = "", expects } = askedOf(version, look.state);
    return `Open question: ${question}${hintOf(expects)}`;
  }
  const prediction =
    version.prediction === undefined ? undefined : sentence(version.prediction.label);
  if (look.state === "predicted")
    return `Prediction recorded: ${prediction ?? ""} Reveal it with aporia_update (figure, reveal true).`;
  if (!version.revealed) return "State: exploring";
  return prediction === undefined
    ? "State: revealed."
    : `State: revealed. Prediction: ${prediction}`;
}

/** The state the view was asked to show, as one line; nothing when the call asked for none. */
function shownLine(shown: Shown): string[] {
  const set = Object.entries(shown.set ?? {}).map(([k, v]) => `${k} = ${String(v)}`);
  const parts = [
    ...(set.length === 0 ? [] : [`set ${set.join(", ")}`]),
    ...(shown.focus === undefined || shown.focus.length === 0
      ? []
      : [`focus ${shown.focus.join(", ")}`]),
  ];
  return parts.length === 0 ? [] : [`Shown with ${parts.join("; ")}.`];
}

/** The identity line of a version: `Fig. N · vM · title`. */
const headOf = (version: FigureVersion): string =>
  `Fig. ${String(version.figure)} · v${String(version.version)} · ${version.title}`;

/** What the model reads after the identity and description: status, shown state, readings, then the truth once revealed. */
function statusLines(version: FigureVersion, look: Look, shown: Shown): string[] {
  const readings =
    look.readouts === undefined || look.readouts.length === 0
      ? []
      : [`Readings: ${look.readouts.map(readingLine).join("; ")}`];
  return [statusOf(version, look), ...shownLine(shown), ...readings, ...look.truth];
}

/** The lines the model reads about one version, in order: identity, description, status, readings, then the truth once revealed. */
const linesOf = (version: FigureVersion, look: Look, shown: Shown): string[] => [
  headOf(version),
  look.description,
  ...statusLines(version, look, shown),
];

/** The saved version after this one, when the figure has one: the person should be shown the latest. */
function newerOf(project: ProjectFile, version: FigureVersion): number | undefined {
  const latest = figureEntry(project, version.figure)?.latest ?? version.version;
  return latest > version.version ? latest : undefined;
}

/** The figure's live card, when one was ever shown. An older version is history, not a card: none. O(figures). */
function cardOf(project: ProjectFile, version: FigureVersion): string | undefined {
  const entry = figureEntry(project, version.figure);
  return entry?.latest === version.version ? entry.live?.card : undefined;
}

function structuredOf(project: ProjectFile, version: FigureVersion, look: Look): ShowStructured {
  const newerVersion = newerOf(project, version);
  const card = cardOf(project, version);
  return {
    project: project.slug,
    figure: version.figure,
    version: version.version,
    ...(card === undefined ? {} : { card }),
    title: version.title,
    state: look.state,
    description: look.description,
    ...askedOf(version, look.state),
    ...(look.readouts === undefined ? {} : { readouts: look.readouts }),
    ...(newerVersion === undefined ? {} : { newerVersion }),
  };
}

/** The widget's metadata: the spec (withheld until the reveal), the prediction, the trail, the language and the shown state. */
function metaOf(
  deps: Pick<ToolDeps, "assetsBase">,
  project: ProjectFile,
  version: FigureVersion,
  look: Pick<Look, "state"> & { readonly shown: Shown },
): ShowMeta {
  const { state, shown } = look;
  const card = cardOf(project, version);
  return {
    project: project.slug,
    figure: version.figure,
    version: version.version,
    ...(card === undefined ? {} : { card }),
    spec: state === "exploring" ? version.spec : withheldSpec(version.spec),
    state,
    ...(version.prediction === undefined ? {} : { prediction: version.prediction }),
    trail: [...version.trail],
    added: [...version.added],
    display: version.display,
    localization: localizationOf(project),
    ...presentationMeta(shown),
    rev: figureEntry(project, version.figure)?.live?.rev ?? 0,
    ...(deps.assetsBase === undefined ? {} : { assetsBase: deps.assetsBase }),
    ...(shown.set === undefined ? {} : { set: { ...shown.set } }),
    ...(shown.focus === undefined ? {} : { focus: [...shown.focus] }),
  };
}

/** What the person may see of a version now. */
function lookOf(project: ProjectFile, version: FigureVersion, shown: Shown): Look {
  const state = stateOf(version);
  const text = textOptionsOf(project);
  const description = describeSpec(version.spec, state === "exploring", text);
  const native =
    state === "exploring" ? readoutsOf(version.spec, shown.set ?? {}, text) : undefined;
  const readouts =
    native === undefined
      ? undefined
      : [
          ...native,
          ...currentReportedReadouts(version, shown).filter(
            (r) => !native.some((n) => n.key === r.key),
          ),
        ];
  const truth = version.revealed ? truthLinesOf(version.spec, truthOf(version.spec, text)) : [];
  return { state, description, readouts, truth };
}

/**
 * The short text of a change to the figure on screen (aporia_update): what changed, then the status, the shown state,
 * the readings and the truth once revealed. No description: the model already has it from aporia_show.
 */
export function updateText(
  project: ProjectFile,
  version: FigureVersion,
  shown: Shown,
  done: string,
): string {
  const look = lookOf(project, version, shown);
  return [`${headOf(version)}: ${done}`, ...statusLines(version, look, shown)].join("\n");
}

/** The view of one saved version. A question waits for its prediction and reveal, so no reading is shown until then. */
export function figureView(
  deps: Pick<ToolDeps, "assetsBase">,
  project: ProjectFile,
  version: FigureVersion,
  shown: Shown = {},
): FigureView {
  const look = lookOf(project, version, shown);
  const { state } = look;
  return {
    text: linesOf(version, look, shown).join("\n"),
    structured: structuredOf(project, version, look),
    meta: metaOf(deps, project, version, { state, shown }),
  };
}

/** Said only to a client that declared MCP Apps support: the card is the visual, so the model must not draw a second one. */
const CARD_RETURNED =
  "Interactive Aporia card returned for this figure. Use the card as the visual; do not render a second copy unless requested.";

/** The tool result of a figure: the text for the model and text-only hosts, structuredContent and _meta as UI data for the widget (MCP Apps: structuredContent is not added to the model's context). */
export function figureResult(
  deps: ToolDeps,
  project: ProjectFile,
  version: FigureVersion,
  shown: Shown = {},
): ToolResult {
  const view = figureView(deps, project, version, shown);
  const text = deps.clientShowsApps?.() === true ? `${view.text}\n${CARD_RETURNED}` : view.text;
  return textResult(text, {
    structuredContent: { ...view.structured },
    _meta: { ...view.meta },
  });
}

function presentationMeta(
  shown: Shown,
): Pick<ShowMeta, "presentation" | "view" | "transition" | "presentationRevision"> {
  return {
    ...(shown.presentationRevision === undefined
      ? {}
      : { presentationRevision: shown.presentationRevision }),
    ...(shown.presentation === undefined ? {} : { presentation: shown.presentation }),
    ...(shown.transition === undefined ? {} : { transition: shown.transition }),
    ...(shown.view === undefined ? {} : { view: shown.view }),
  };
}
