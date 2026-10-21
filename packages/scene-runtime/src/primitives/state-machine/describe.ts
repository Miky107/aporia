import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import { messagesOf } from "../../i18n/messages.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { readAutomaton } from "./automaton.js";
import { inputText } from "./caption.js";

/** O(S+T) The contract's sentence over the state count, the current state (or "none") and the word (or "none"). Never throws. */
export function describeStateMachine(props: Props, derived: Derived, ctx: RenderCtx): string {
  const a = readAutomaton(props);
  return fillDescribe(
    PRIMITIVES["state-machine"].a11y.describe,
    {
      states: a.states,
      current: a.current ?? messagesOf(ctx.lang).none,
      input: inputText(a.input, ctx.lang),
      derived,
    },
    ctx.lang,
  );
}
