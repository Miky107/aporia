// OP-03.stream: hard cap on visible output characters; excess is cut, not blocked.
import type { GuardrailsConfig } from "../config/schema.js";
import { flag, pass } from "../results.js";
import type { StreamGuard, StreamGuardState } from "../types.js";

export const outputCapStreamGuard = (cfg: GuardrailsConfig): StreamGuard => ({
  id: "OP-03.stream",
  holdBack: 0,
  start(): StreamGuardState {
    const max = cfg.budgets.maxOutputChars;
    let seen = 0;
    let announced = false;
    return {
      feed(chunk) {
        const room = Math.max(0, max - seen);
        seen += chunk.length;
        if (chunk.length <= room) return pass(chunk);
        const text = chunk.slice(0, room);
        if (announced) return pass(text);
        announced = true;
        return flag(text, { reasons: ["truncated"] });
      },
      end: () => pass(""),
    };
  },
});
