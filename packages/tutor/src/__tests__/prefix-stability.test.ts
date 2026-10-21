import type { ModelRequest, SystemBlock } from "@aporia/model-runtime";
import { describe, expect, it } from "vitest";
import { createHarness, interpretationOf, planOf } from "../testing/index.js";

const isPlanTurn = (r: ModelRequest): boolean =>
  r.output.kind === "json" && r.output.name.replace(/^emit_/, "") === "plan_turn";

const cachedOf = (r: ModelRequest): SystemBlock[] => r.system.filter((b) => b.cache);

describe("prefix stability across turns of one thread", () => {
  it("sends byte-identical cached system layers on every plan.turn, and only the volatile tail changes", async () => {
    const h = createHarness({
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }, { json: interpretationOf() }],
        plan_turn: [{ json: planOf() }, { json: planOf() }],
      },
    });
    await h.turn("¿Qué es una integral?");
    await h.turn("Dame un ejemplo");

    const planned = h.provider.requests.filter(isPlanTurn);
    expect(planned).toHaveLength(2);
    const [first, second] = planned;
    if (!first || !second) throw new Error("two plan.turn requests expected");

    expect(cachedOf(first).length).toBeGreaterThan(0);
    expect(JSON.stringify(cachedOf(second))).toBe(JSON.stringify(cachedOf(first)));
    expect(first.system.at(-1)?.cache).toBe(false);
    expect(second.system.at(-1)?.text).not.toBe(first.system.at(-1)?.text);
  });
});
