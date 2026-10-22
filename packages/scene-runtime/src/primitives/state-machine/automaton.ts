import { asBoolean, asString, RenderError, type Props } from "../../props/read.js";
import { recordsOf } from "../shared/records.js";
import type { Tone } from "../shared/tones.js";

export interface State {
  readonly id: string;
  readonly label?: string;
  readonly accepting: boolean;
}

/** A class of characters a transition consumes one of, instead of its literal symbol. */
export type MatchClass = "letter" | "digit" | "alnum" | "space" | "any";

export interface Transition {
  readonly from: string;
  /** The symbol consumed, possibly several characters, or the label of `match`; never empty. */
  readonly on: string;
  readonly to: string;
  readonly match?: MatchClass;
  readonly tone?: Tone;
  /** A missing or proposed transition: drawn, never taken. */
  readonly dashed?: boolean;
}

/** The first character of a word, when it belongs to each class (Unicode-aware). */
const CLASSES: Readonly<Record<MatchClass, RegExp>> = {
  letter: /^\p{L}/u,
  digit: /^\p{Nd}/u,
  alnum: /^[\p{L}\p{Nd}]/u,
  space: /^\s/u,
  any: /^./su,
};

const TONES: readonly Tone[] = ["ink", "accent", "tension", "muted"];

const oneOf = <T extends string>(value: unknown, options: readonly T[]): T | undefined =>
  options.find((o) => o === value);

/** O(1) A transition record read leniently: an unknown class or tone is ignored. */
function transitionOf(t: Props): Transition {
  const match = oneOf(t["match"], Object.keys(CLASSES) as MatchClass[]);
  const tone = oneOf(t["tone"], TONES);
  return {
    from: text(t["from"]),
    on: text(t["on"]),
    to: text(t["to"]),
    ...(match ? { match } : {}),
    ...(tone ? { tone } : {}),
    ...(asBoolean(t["dashed"], false) ? { dashed: true } : {}),
  };
}

export interface Automaton {
  readonly states: readonly State[];
  readonly transitions: readonly Transition[];
  /** The first listed state, where a run begins. */
  readonly start: string | undefined;
  /** The state shown as current, when given. */
  readonly current: string | undefined;
  /** The word to run; "" is the empty word, undefined means no word was given. */
  readonly input: string | undefined;
}

const text = (value: unknown): string => asString(value, "");

/** O(S+T) Lenient read of the props: malformed entries are skipped, so derive and describe never throw. */
export function readAutomaton(props: Props): Automaton {
  const states = recordsOf(props["states"])
    .map((s): State => ({
      id: text(s["id"]),
      label: text(s["label"]) || text(s["id"]),
      accepting: asBoolean(s["accepting"], false),
    }))
    .filter((s) => s.id !== "");
  const transitions = recordsOf(props["transitions"])
    .map(transitionOf)
    .filter((t) => t.from !== "" && t.to !== "" && t.on !== "");
  const current = text(props["current"]);
  const input = props["input"];
  return {
    states,
    transitions,
    start: states[0]?.id,
    current: current === "" ? undefined : current,
    input: typeof input === "string" ? input : undefined,
  };
}

/** O(S+T) Strict read used when rendering: every listed state and transition must name what it needs. */
export function parseAutomaton(props: Props): Automaton {
  for (const s of recordsOf(props["states"])) {
    if (text(s["id"]) === "") throw new RenderError("state ids must not be empty");
  }
  for (const t of recordsOf(props["transitions"])) {
    if (text(t["on"]) === "") throw new RenderError("every transition needs an on symbol");
  }
  return readAutomaton(props);
}

/** A transition that can be taken, and the number of code units of the word it consumes. */
export interface Step {
  readonly transition: Transition;
  readonly length: number;
}

/** O(|on|) Code units of `rest` that `t` consumes: its literal symbol, or one character of its class; 0 when it cannot. */
export function consumes(t: Transition, rest: string): number {
  if (t.match === undefined) return rest.startsWith(t.on) ? t.on.length : 0;
  return CLASSES[t.match].exec(rest)?.[0].length ?? 0;
}

/** O(1) True when `next` beats `best`: it consumes more, or as much as a literal against a class. */
const beats = (next: Step, best: Step | undefined): boolean =>
  best === undefined ||
  next.length > best.length ||
  (next.length === best.length &&
    next.transition.match === undefined &&
    best.transition.match !== undefined);

/**
 * O(T) The transition from `state` that consumes the longest prefix of `rest` (a literal beats a class of the same
 * length, ties go to the first listed); dashed transitions are never taken.
 */
export function longestStep(a: Automaton, state: string, rest: string): Step | undefined {
  let best: Step | undefined;
  for (const t of a.transitions) {
    if (t.from !== state || t.dashed === true) continue;
    const length = consumes(t, rest);
    const next = { transition: t, length };
    if (length > 0 && beats(next, best)) best = next;
  }
  return best;
}

/** O(N*T) Runs the whole word from the start state: accepted when every symbol is consumed and the end state accepts. */
export function accepts(a: Automaton, input: string): boolean {
  let state = a.start;
  let rest = input;
  if (state === undefined) return false;
  while (rest.length > 0) {
    const step = longestStep(a, state, rest);
    if (step === undefined) return false;
    state = step.transition.to;
    rest = rest.slice(step.length);
  }
  return a.states.some((s) => s.id === state && s.accepting);
}
