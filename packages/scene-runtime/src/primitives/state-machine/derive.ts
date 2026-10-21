import type { Props } from "../../props/read.js";
import type { Derived } from "../types.js";
import { accepts, readAutomaton } from "./automaton.js";

/** O(N*T) `accepted`: 1 when the given word is accepted from the start state, else 0 (also 0 when no word is given). Never throws. */
export function deriveStateMachine(props: Props): Derived {
  const a = readAutomaton(props);
  return { accepted: a.input !== undefined && accepts(a, a.input) ? 1 : 0 };
}
