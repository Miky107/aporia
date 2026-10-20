// OUT-02.stream: strips <think>…</think> across chunk boundaries (carry < 8 chars).
import { createThinkStripper } from "../output/think.js";
import { flag, pass } from "../results.js";
import type { StreamGuard, StreamGuardState } from "../types.js";

export const thinkStreamGuard = (): StreamGuard => ({
  id: "OUT-02.stream",
  holdBack: 0,
  start(): StreamGuardState {
    const s = createThinkStripper();
    let reported = false;
    const emit = (text: string) => {
      if (s.stripped() && !reported) {
        reported = true;
        return flag(text, { reasons: ["reasoning_stripped"] });
      }
      return pass(text);
    };
    return { feed: (chunk) => emit(s.push(chunk)), end: () => emit(s.finish()) };
  },
});
