import { asBoolean, asString, RenderError, type Props } from "../../props/read.js";
import { recordsOf } from "../shared/records.js";

export interface State {
  readonly id: string;
  readonly label?: string;
  readonly accepting: boolean;
}

export interface Transition {
  readonly from: string;
  /** The symbol consumed, possibly several characters; never empty. */
  readonly on: string;
  readonly to: string;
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
    .map((t): Transition => ({ from: text(t["from"]), on: text(t["on"]), to: text(t["to"]) }))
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

/** O(T) The transition from `state` whose symbol is the longest prefix of `rest`; ties go to the first listed. */
export function longestStep(a: Automaton, state: string, rest: string): Transition | undefined {
  let best: Transition | undefined;
  for (const t of a.transitions) {
    if (t.from !== state || !rest.startsWith(t.on)) continue;
    if (best === undefined || t.on.length > best.on.length) best = t;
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
    state = step.to;
    rest = rest.slice(step.on.length);
  }
  return a.states.some((s) => s.id === state && s.accepting);
}
