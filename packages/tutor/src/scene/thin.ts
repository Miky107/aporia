import type { SceneSpec } from "@aporia/core/generated";
import type { Sweep } from "@aporia/scene-runtime";

/** What the request is asked to show, and in which language the figure is written. */
export interface Asked {
  /** The planner's one-line intent for the figure (at most 160 characters). */
  readonly intent?: string | undefined;
  /** The learner's language tag for the turn (`es`, `en-GB`, ...). */
  readonly lang?: string | undefined;
}

type Lang = "en" | "es";

/** Fewest words the request must name for the comparison to mean anything. */
const MIN_WORDS = 3;
/** Share of the request's words some moving part must carry, below which the figure is thin. */
const MIN_COVERAGE = 0.25;
/** Words of a request and of a figure label are compared on this many leading letters. */
const STEM = 5;
const LABEL_MIN = 4;
const SHOWN_WORDS = 5;
/** Distinct named things moving under the controls from which a figure is no bare decoration, whatever its words. */
const RICH = 5;

const MARKERS: Readonly<Record<Lang, ReadonlySet<string>>> = {
  en: new Set(
    "the of and with how that this between from when into are does what why while each their".split(
      " ",
    ),
  ),
  es: new Set(
    "el los las del con para por que como una entre desde cuando sobre cada son esta este donde hasta mientras sus".split(
      " ",
    ),
  ),
};

/** Function words and the verbs a request is phrased with: they name no subject, so no figure label carries them. */
const GENERIC = new Set(
  (
    "about above after again being between could during every explain explains illustrate illustrates learn learner learners other " +
    "should shows showing show student their there these those through understand understanding using visualize where which while " +
    "would compare comparing figure scene diagram interactive slider choose chooses observe observes write writes given whose " +
    "under number reader readers change changes changing " +
    "acerca ademas antes cuando cual cuales donde durante entre explica explicar hasta ilustra ilustrar mismo mostrar muestra " +
    "muestran otros partir sobre segun tambien visualizar entender comprender estudiante aprender comparar figura escena diagrama " +
    "interactivo mientras desde cuyo cuyos cuyas numero lector lectores cambia cambian cambiar elegir observar escribir dado"
  ).split(" "),
);

/** O(text) Lower-case words with their accents removed. */
const wordsOf = (text: string): string[] =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .match(/\p{L}+/gu) ?? [];

/** O(words) The language the words are written in, or undefined when they do not say. */
function languageOf(words: readonly string[]): Lang | undefined {
  const score = (lang: Lang): number => words.filter((w) => MARKERS[lang].has(w)).length;
  const en = score("en");
  const es = score("es");
  if (en === es) return undefined;
  return en > es ? "en" : "es";
}

/** Two words that share their first letters, up to `STEM`, and at least `LABEL_MIN` of them. */
function near(a: string, b: string): boolean {
  const n = Math.min(STEM, a.length, b.length);
  return n >= LABEL_MIN && a.slice(0, n) === b.slice(0, n);
}

/** O(words) The request's subject words, one per leading stem, in order. */
function subjectOf(intent: string): string[] {
  const byStem = new Map<string, string>();
  for (const word of wordsOf(intent)) {
    const stem = word.slice(0, STEM);
    if (word.length >= STEM && !GENERIC.has(word) && !byStem.has(stem)) byStem.set(stem, word);
  }
  return [...byStem.values()];
}

/** O(labels x text) How many distinct named things the labels are: a readout counting up is one thing, not many. */
function namedThings(labels: readonly string[]): number {
  const names = labels.map((label) =>
    wordsOf(label)
      .filter((w) => w.length >= LABEL_MIN)
      .join(" "),
  );
  return new Set(names.filter((name) => name !== "")).size;
}

const shown = (labels: readonly string[]): string =>
  [...new Set(labels)].slice(0, SHOWN_WORDS).join(", ");

/** Whether the figure has a control and something that moves under it. */
const moves = (sweep: Sweep | undefined): sweep is Sweep =>
  sweep !== undefined && sweep.interactive && sweep.changing.length > 0;

/** O(words) The request's subject words, or none when the check cannot be made: no request, a language it is not written in, too few words. */
function subjectAsked(asked: Asked): string[] {
  const lang = asked.lang?.slice(0, 2).toLowerCase();
  if (
    asked.intent === undefined ||
    lang === undefined ||
    languageOf(wordsOf(asked.intent)) !== lang
  )
    return [];
  const subject = subjectOf(asked.intent);
  return subject.length < MIN_WORDS ? [] : subject;
}

/**
 * Why a figure is thin, or undefined when it is not (or cannot be told). A figure with controls is thin when what moves
 * under them names too few of the words the request is about: the controls then drive a decoration, not the thing asked.
 * The comparison is by words only, never by topic, and it is skipped when the request is not in the figure's language,
 * or when the controls move at least `RICH` distinct named things: that is a figure of many parts, whatever it calls them.
 * O(words of the request x words of the moving labels).
 */
export function thinProblem(sweep: Sweep | undefined, asked: Asked): string | undefined {
  if (!moves(sweep)) return undefined;
  const subject = subjectAsked(asked);
  if (subject.length === 0) return undefined;
  const named = [...sweep.changing, ...sweep.controls].filter((label) => /\p{L}/u.test(label));
  if (namedThings(named) >= RICH) return undefined;
  const moving = named.flatMap((label) => wordsOf(label).filter((w) => w.length >= LABEL_MIN));
  const absent = subject.filter((word) => !moving.some((m) => near(word, m)));
  if ((subject.length - absent.length) / subject.length >= MIN_COVERAGE) return undefined;
  const lead =
    named.length === 0
      ? "moving the controls changes only unnamed values"
      : `moving the controls changes only ${shown(named)}`;
  return (
    `${lead}; the request also names ${shown(absent)}. ` +
    "Make a part, an arrow, a value or a text that names them depend on a control, so the figure shows them at work"
  );
}

/** Primitives that put numbers or words on the figure and draw nothing of the thing itself. */
const TEXT_ONLY: ReadonlySet<string> = new Set(["label-readout", "text-frame"]);

/**
 * Why a figure shows nothing to look at, or undefined when it draws something: every primitive is a number or a text, so
 * the control moves a readout, not the thing the request is about. By primitive type only, never by topic. O(primitives).
 */
export function bareProblem(spec: SceneSpec): string | undefined {
  if (spec.primitives.length === 0 || !spec.primitives.every((p) => TEXT_ONLY.has(p.type)))
    return undefined;
  return (
    "the figure is only numbers and text, with nothing drawn; draw the thing itself with a primitive that has a shape " +
    "(an assembly of pieces with forces or joints bound to the parameters, shapes, or a curve on axes) and keep the numbers as readouts beside it"
  );
}
