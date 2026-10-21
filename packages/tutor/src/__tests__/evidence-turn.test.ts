import { SessionEventSchema } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import { createHarness, THREAD_ID, type TurnOutcome } from "../testing/index.js";

const names = (o: TurnOutcome): string[] => o.events.map((e) => e.event);
const dataOf = (o: TurnOutcome, event: string): Record<string, unknown> | undefined =>
  o.events.find((e) => e.event === event)?.data;

function expectContractValid(o: TurnOutcome): void {
  for (const e of o.events)
    expect(SessionEventSchema.safeParse(e).success, JSON.stringify(e)).toBe(true);
}

const control = (value: number, clientSeq = 0) => ({
  clientSeq,
  lang: "en",
  modality: "gesture" as const,
  gesture: { kind: "control_change" as const, param: "stage", value },
});

describe("turn loop: control change is evidence only", () => {
  it("settles a control change with the completion alone, without speech, a moment or a model call", async () => {
    const h = createHarness();
    const out = await h.turn("", { utterance: control(2) });
    expectContractValid(out);
    expect(h.tasks()).toEqual([]);
    expect(names(out)).toEqual(["turn.completed"]);
    expect(dataOf(out, "turn.completed")).toMatchObject({
      awaiting: "learner",
      degraded: false,
      evidenceOnly: true,
      reason: "done",
    });
    expect(out.result).toMatchObject({
      status: "done",
      move: "none",
      momentId: null,
      calls: 0,
      degraded: false,
    });
  });

  it("stays silent through a whole playback: each stage is a completion and no model call", async () => {
    const h = createHarness();
    const outs: TurnOutcome[] = [];
    for (const [i, value] of [1, 2, 3].entries())
      outs.push(await h.turn("", { utterance: control(value, i) }));
    for (const out of outs) {
      expectContractValid(out);
      expect(names(out)).toEqual(["turn.completed"]);
    }
    expect(h.tasks()).toEqual([]);
  });

  it("records no conversation turn for a control change", async () => {
    const h = createHarness();
    await h.turn("", { utterance: control(2) });
    const state = await h.context.load(THREAD_ID);
    expect(state.turnCount).toBe(0);
  });
});
