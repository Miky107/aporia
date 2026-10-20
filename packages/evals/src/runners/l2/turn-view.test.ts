import type { SessionEvent } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import { projectTurns, viewOf } from "./turn-view";

const ev = (event: string, data: Record<string, unknown>): SessionEvent => ({ event, data }) as unknown as SessionEvent;

describe("viewOf", () => {
  it("is empty for a turn that emitted nothing", () => {
    expect(viewOf([])).toMatchObject({ text: "", momentCreated: false, degraded: false, safety: null, move: null, awaiting: null });
  });

  it("joins deltas and reads the completion", () => {
    const view = viewOf([
      ev("tutor.delta", { turnId: "s-t0", text: "Look." }),
      ev("tutor.delta", { turnId: "s-t0", text: "What do you see?" }),
      ev("turn.completed", { turnId: "s-t0", awaiting: "learner", degraded: false, move: "hint" }),
    ]);
    expect(view).toMatchObject({ text: "Look. What do you see?", say: "Look. What do you see?", move: "hint", awaiting: "learner" });
  });

  it("flags degradation, fallback, interruption and safety", () => {
    const view = viewOf([
      ev("scene.degraded", { turnId: "s-t0" }),
      ev("tutor.fallback", { turnId: "s-t0" }),
      ev("tutor.interrupted", { turnId: "s-t0" }),
      ev("safety.escalated", { turnId: "s-t0", category: "self_harm" }),
    ]);
    expect(view).toMatchObject({ degraded: true, fallback: true, interrupted: true, safety: "self_harm" });
  });
});

describe("projectTurns", () => {
  it("assigns events to turns by turn id and ignores events without one", () => {
    const views = projectTurns("s", 2, [
      ev("tutor.delta", { turnId: "s-t1", text: "dos" }),
      ev("tutor.delta", { turnId: "s-t0", text: "uno" }),
      ev("heartbeat", {}),
    ]);
    expect(views.map((view) => view.text)).toEqual(["uno", "dos"]);
  });
});
