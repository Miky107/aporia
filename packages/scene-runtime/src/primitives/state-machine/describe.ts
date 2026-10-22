import { message } from "../../a11y/template.js";
import { templateOf } from "../../i18n/locale.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { readAutomaton } from "./automaton.js";
import { inputText } from "./caption.js";

/** O(S+T) The contract's sentence over the state count, the current state (or "none") and the word (or "none"). Never throws. */
export function describeStateMachine(props: Props, derived: Derived, ctx: RenderCtx): string {
  const a = readAutomaton(props);
  return message(
    "describe.state-machine",
    {
      states: a.states,
      current: a.current ?? templateOf(ctx.locale, "word.none"),
      input: inputText(a.input, ctx.locale),
      derived,
    },
    ctx.locale,
  );
}
