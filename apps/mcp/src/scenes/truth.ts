// What the server computes from a spec with scene-runtime: the open question, the accessible description (without what
// would answer it), the readouts and the truth revealed after a prediction. The model never computes any of this.
import { renderScene } from "@aporia/scene-runtime";
import { MESSAGES, type MessageKey } from "../shared/messages.js";
import type { ExpectsKind, Readout } from "../shared/types.js";

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const field = (value: unknown, key: string): unknown => (isObject(value) ? value[key] : undefined);

export const EXPECTS = [
  "direction",
  "value",
  "order",
  "shape",
  "choice_free",
  "span_ref",
  "form",
  "stance",
] as const satisfies readonly ExpectsKind[];

export interface OpenQuestion {
  readonly text: string;
  readonly expects?: ExpectsKind;
}

/** The figure's open question, if it has one. */
export function questionOf(spec: unknown): OpenQuestion | undefined {
  const question = field(spec, "question");
  const text = field(question, "text");
  if (typeof text !== "string" || text.trim() === "") return undefined;
  const kind = field(field(question, "expects"), "kind");
  const expects = EXPECTS.find((k) => k === kind);
  return expects === undefined ? { text } : { text, expects };
}

const primitivesOf = (spec: unknown): Json[] => {
  const list = field(spec, "primitives");
  return Array.isArray(list) ? list.filter(isObject) : [];
};

/** The person's language (BCP-47) and the catalog the server ships for it; both come from the project. */
export interface TextOptions {
  readonly locale?: string;
  readonly messages?: Readonly<Record<string, string>>;
}

/**
 * The primitives whose visual states a computed value: readouts, callouts, overlays and tables. Only these wait for the
 * prediction; the frame, the plotted model, areas and the parts of the figure stay visible, and the runtime masks the
 * derived values their text names until the reveal (`maskDerived`).
 */
const ANSWER_TYPES: ReadonlySet<unknown> = new Set<unknown>([
  "label-readout",
  "callouts",
  "prediction-overlay",
  "table",
]);

/** An answer-carrying primitive without a reveal of its own waits for the prediction; any other primitive is shown as authored. */
const withheldBeforeReveal = (p: Json): Json =>
  ANSWER_TYPES.has(p["type"]) && p["revealAfter"] === undefined
    ? { ...p, revealAfter: "prediction" }
    : p;

/** The spec as it may be shown before the reveal: only the answer-carrying primitives wait for the prediction. O(primitives). */
export const withheldSpec = (spec: unknown): unknown =>
  isObject(spec) ? { ...spec, primitives: primitivesOf(spec).map(withheldBeforeReveal) } : spec;

/** A word of at least two letters: a description without one is only punctuation, and says nothing. */
const WORD = /\p{L}{2,}/u;

/** `template` with `{name}` replaced by `vars[name]`, the same rule as the widget's fill (widget/shared/i18n.ts). O(template). */
const fill = (template: string, vars: Readonly<Record<string, string>>): string =>
  template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in vars ? String(vars[name]) : whole,
  );

/** A sentence from the catalog: the project's translation of the key when it has one, else the English template. O(template). */
function catalogSentence(
  key: MessageKey,
  vars: Readonly<Record<string, string>>,
  text: TextOptions,
): string {
  const given = text.messages?.[key];
  return fill(given === undefined || given === "" ? MESSAGES[key] : given, vars);
}

/**
 * A description that says no words (only punctuation, as an empty scene gives) becomes a catalog sentence: the open
 * question, or the figure sentence when there is none. Any other description is returned as it is. O(description).
 */
export function withCatalogFallback(
  described: string,
  spec: unknown,
  text: TextOptions = {},
): string {
  if (WORD.test(described)) return described;
  const question = questionOf(spec)?.text;
  return question === undefined
    ? catalogSentence("widget.describe.figure", {}, text)
    : catalogSentence("widget.describe.question", { question }, text);
}

/**
 * Accessible description. Before the reveal, answer-carrying primitives are withheld and derived values are masked, so the
 * text does not answer the question.
 */
export function describeSpec(spec: unknown, revealed: boolean, text: TextOptions = {}): string {
  const described = revealed
    ? renderScene(spec, { ...text }).a11yText
    : renderScene(withheldSpec(spec), { ...text, revealed: [], maskDerived: true }).a11yText;
  return withCatalogFallback(described, spec, text);
}

type Scalar = string | number | boolean;
const isScalar = (v: unknown): v is Scalar =>
  typeof v === "string" || typeof v === "number" || typeof v === "boolean";

/**
 * Decimal places a reading keeps: four significant digits, and never fewer than its integer digits (12345.67 reads
 * 12346, 2.82843 reads 2.828, 0.0123456 reads 0.01235). With integerDigits = floor(log10|x|) + 1 this is
 * clamp(4 - integerDigits, 0, 6). Zero keeps none. O(1).
 */
export const decimalsOf = (value: number): number =>
  Math.min(6, Math.max(0, 3 - Math.floor(Math.log10(Math.abs(value)))));

/** The project's locale for readings, English when it gives none. */
const localeOf = (text: TextOptions): string => text.locale ?? "en";

/**
 * A reading as a person reads it in the locale: a number to decimalsOf(value) decimals, without grouping, so 12346 stays
 * 12346. Text and booleans are returned as they are; a non-finite number reads as its JavaScript name. O(1).
 */
export function formatReading(value: Scalar, locale: string): string | boolean {
  if (typeof value === "boolean" || typeof value === "string") return value;
  if (!Number.isFinite(value)) return String(value);
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: decimalsOf(value),
    useGrouping: false,
  }).format(value);
}

/** Readout values at `params` (initial values by default), with provenance `computed`. */
type Derived = ReturnType<typeof renderScene>["derived"];

/** What a label-readout shows: the model value its `value` prop names ("$sum"), else the primitive's own derived value. */
const readingOf = (derived: Derived, primitive: Json): unknown => {
  const ref = primitive["value"];
  const name = typeof ref === "string" ? /^\$([A-Za-z_]\w*)$/.exec(ref)?.[1] : undefined;
  if (name !== undefined && derived["model"]?.[name] !== undefined) return derived["model"][name];
  return derived[String(primitive["id"])]?.["value"];
};

export function readoutsOf(
  spec: unknown,
  params: Readonly<Record<string, number>> = {},
  text: TextOptions = {},
): Readout[] {
  const { derived } = renderScene(spec, { ...text, params });
  const locale = localeOf(text);
  return primitivesOf(spec)
    .filter((p) => p["type"] === "label-readout" && typeof p["id"] === "string")
    .flatMap((p) => {
      const key = String(p["id"]);
      const value = readingOf(derived, p);
      if (!isScalar(value)) return [];
      const label = typeof p["label"] === "string" ? p["label"] : key;
      const unit = typeof p["unit"] === "string" ? { unit: p["unit"] } : {};
      return [
        {
          key,
          label,
          value: formatReading(value, locale),
          provenance: "computed" as const,
          ...unit,
        },
      ];
    });
}

export interface ProbeTruth {
  readonly readout: string;
  readonly param: string;
  readonly from: number;
  readonly to: number;
  /** The readings before and after the move, as the person reads them in the project's locale. */
  readonly before?: string | boolean;
  readonly after?: string | boolean;
  readonly direction?: "up" | "down" | "same";
}

export interface Truth {
  readonly readouts: readonly Readout[];
  readonly probe?: ProbeTruth;
  readonly order?: readonly string[];
}

const directionOf = (before: unknown, after: unknown): ProbeTruth["direction"] => {
  if (typeof before !== "number" || typeof after !== "number") return undefined;
  const delta = after - before;
  return Math.abs(delta) < 1e-9 ? "same" : delta > 0 ? "up" : "down";
};

/** The reading of a readout at `params`, unrounded (the direction of a probe compares these); undefined when it has none. */
const valueAt = (
  spec: unknown,
  readout: string,
  params: Record<string, number>,
  text: TextOptions,
): Scalar | undefined => {
  const primitive = primitivesOf(spec).find((p) => p["id"] === readout);
  if (primitive === undefined) return undefined;
  const value = readingOf(renderScene(spec, { ...text, params }).derived, primitive);
  return isScalar(value) ? value : undefined;
};

function probeTruth(spec: unknown, text: TextOptions): ProbeTruth | undefined {
  const probe = field(field(spec, "question"), "probe");
  const readout = field(probe, "readout");
  const param = field(probe, "param");
  const from = field(probe, "from");
  const to = field(probe, "to");
  if (
    typeof readout !== "string" ||
    typeof param !== "string" ||
    typeof from !== "number" ||
    typeof to !== "number"
  )
    return undefined;
  const beforeValue = valueAt(spec, readout, { [param]: from }, text);
  const afterValue = valueAt(spec, readout, { [param]: to }, text);
  const direction = directionOf(beforeValue, afterValue);
  const locale = localeOf(text);
  return {
    readout,
    param,
    from,
    to,
    ...(beforeValue === undefined ? {} : { before: formatReading(beforeValue, locale) }),
    ...(afterValue === undefined ? {} : { after: formatReading(afterValue, locale) }),
    ...(direction === undefined ? {} : { direction }),
  };
}

/** The true order of a timeline or sequence model (`model.data.events` by `order` or `at`). */
function eventOrder(spec: unknown): string[] | undefined {
  const events = field(field(field(spec, "model"), "data"), "events");
  if (!Array.isArray(events)) return undefined;
  const keyed = events
    .filter(isObject)
    .map((e) => ({ id: String(e["id"]), key: e["order"] ?? e["at"] }));
  return keyed
    .sort((a, b) => String(a.key).localeCompare(String(b.key), undefined, { numeric: true }))
    .map((e) => e.id);
}

/** The label of each event of a timeline or sequence model, by id, so the true order can be named. O(events). */
export function eventLabelsOf(spec: unknown): Map<string, string> {
  const events = field(field(field(spec, "model"), "data"), "events");
  if (!Array.isArray(events)) return new Map();
  return new Map(
    events
      .filter(isObject)
      .map(
        (e) =>
          [String(e["id"]), typeof e["label"] === "string" ? e["label"] : String(e["id"])] as const,
      ),
  );
}

/** Everything the figure reveals once the person has predicted. */
export function truthOf(spec: unknown, text: TextOptions = {}): Truth {
  const probe = probeTruth(spec, text);
  const order = eventOrder(spec);
  return {
    readouts: readoutsOf(spec, {}, text),
    ...(probe === undefined ? {} : { probe }),
    ...(order === undefined ? {} : { order }),
  };
}
