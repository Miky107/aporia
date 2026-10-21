import { describe, expect, it } from "vitest";

import { createdEvent, eventFor, SAMPLES } from "../../test/events";
import { MOMENT_ID, TURN_ID } from "../../test/fixtures";
import type { SessionEvent, SessionEventName } from "../session/contracts";
import { reduceThreadEvent } from "./reduceThreadEvent";
import { appendLearnerMessage, EMPTY_THREAD, findTutor } from "./threadData";
import { threadColumn } from "./threadScenes";
import type { ThreadData } from "./threadTypes";

function run(data: ThreadData, events: readonly SessionEvent[]): ThreadData {
  return events.reduce(reduceThreadEvent, data);
}

describe("reduceThreadEvent", () => {
  it("handles every asyncapi event name and records its seq", () => {
    for (const name of Object.keys(SAMPLES) as SessionEventName[]) {
      const event = eventFor(name, SAMPLES[name], 7);
      expect(reduceThreadEvent(EMPTY_THREAD, event).lastSeq, name).toBe(7);
    }
  });

  it("drops events at or below the last applied seq", () => {
    const data = run(EMPTY_THREAD, [eventFor("tutor.delta", { text: "Uno." }, 2)]);
    const replayed = reduceThreadEvent(data, eventFor("tutor.delta", { text: "Dos." }, 2));
    expect(replayed).toBe(data);
  });

  it("joins streamed deltas of one turn into one narration", () => {
    const data = run(EMPTY_THREAD, [
      eventFor("tutor.delta", { text: "Piensa en esto." }, 1),
      eventFor("tutor.delta", { text: "¿Qué ves?" }, 2),
    ]);
    expect(findTutor(data, TURN_ID)?.text).toBe("Piensa en esto. ¿Qué ves?");
  });

  it("cuts the narration at spokenUntil on tutor.interrupted", () => {
    const data = run(EMPTY_THREAD, [
      eventFor("tutor.delta", { text: "Uno. Dos." }, 1),
      eventFor("tutor.interrupted", { spokenUntil: 4 }, 2),
    ]);
    expect(findTutor(data, TURN_ID)?.text).toBe("Uno.");
  });

  it("adds a drawing figure once, under its turn", () => {
    const data = run(EMPTY_THREAD, [createdEvent(1), createdEvent(1)]);
    expect(data.figureOrder).toEqual([MOMENT_ID]);
    expect(data.figures[MOMENT_ID]?.status).toBe("drawing");
    expect(findTutor(data, TURN_ID)?.figureIds).toEqual([MOMENT_ID]);
  });

  it("applies patches in order and makes the figure ready on its final patch", () => {
    const data = run(EMPTY_THREAD, [
      createdEvent(1),
      eventFor("moment.patch", { momentId: MOMENT_ID, patchSeq: 0, ops: [] }, 2),
    ]);
    expect(data.figures[MOMENT_ID]?.status).toBe("drawing");
    expect(data.figures[MOMENT_ID]?.cursor.applied).toBe(0);
    const final = reduceThreadEvent(
      data,
      eventFor("moment.patch", { momentId: MOMENT_ID, patchSeq: 1, ops: [], final: true }, 3),
    );
    expect(final.figures[MOMENT_ID]?.status).toBe("ready");
  });

  it("gives the figure its slow layer when moment.slow_ready names it", () => {
    const data = run(EMPTY_THREAD, [
      createdEvent(1),
      eventFor("moment.slow_ready", { momentId: MOMENT_ID, sandboxRef: "sbx-1" }, 2),
    ]);
    expect(data.figures[MOMENT_ID]?.sandboxRef).toBe("sbx-1");
  });
});

describe("reduceThreadEvent: figure settlement", () => {
  it("settles drawing figures and completes the turn on turn.completed", () => {
    const data = run(EMPTY_THREAD, [
      createdEvent(1),
      eventFor("turn.completed", { awaiting: "learner", reason: "done", degraded: false }, 2),
    ]);
    expect(data.figures[MOMENT_ID]?.status).toBe("ready");
    expect(findTutor(data, TURN_ID)).toMatchObject({ done: true, reason: "done" });
  });

  it("marks drawing figures unavailable for an aborted turn", () => {
    const data = run(EMPTY_THREAD, [
      createdEvent(1),
      eventFor("turn.completed", { awaiting: "none", reason: "aborted", degraded: true }, 2),
    ]);
    expect(data.figures[MOMENT_ID]).toMatchObject({ status: "unavailable", reason: "tutor" });
  });

  it("marks pending figures unavailable on tutor.fallback and notes the fallback", () => {
    const data = run(EMPTY_THREAD, [
      createdEvent(1),
      eventFor("tutor.fallback", { strategy: "text_only", reason: "budget" }, 2),
    ]);
    expect(data.figures[MOMENT_ID]).toMatchObject({ status: "unavailable", reason: "tutor" });
    expect(findTutor(data, TURN_ID)?.notes).toEqual(["fallback"]);
  });

  it("marks the figure degraded on scene.degraded", () => {
    const data = run(EMPTY_THREAD, [
      createdEvent(1),
      eventFor("scene.degraded", SAMPLES["scene.degraded"], 2),
    ]);
    expect(data.figures[MOMENT_ID]).toMatchObject({ status: "unavailable", reason: "degraded" });
  });

  it("marks the figure invalid on scene.invalid without keeping the server error text", () => {
    const payload = { momentId: MOMENT_ID, errors: ["secret detail"] };
    const data = run(EMPTY_THREAD, [createdEvent(1), eventFor("scene.invalid", payload, 2)]);
    expect(data.figures[MOMENT_ID]).toMatchObject({ status: "unavailable", reason: "invalid" });
    expect(JSON.stringify(data.figures[MOMENT_ID])).not.toContain("secret detail");
  });
});

describe("reduceThreadEvent: evidence, notes and pins", () => {
  it("marks evidence on the figure: tension sends it to review", () => {
    const base = run(EMPTY_THREAD, [createdEvent(1)]);
    const tension = reduceThreadEvent(
      base,
      eventFor("evidence.recorded", { ...SAMPLES["evidence.recorded"], outcome: "tension" }, 2),
    );
    expect(tension.figures[MOMENT_ID]?.evidence).toBe("review");
  });

  it("marks a consistent justification as explained", () => {
    const base = run(EMPTY_THREAD, [createdEvent(1)]);
    const justified = reduceThreadEvent(
      base,
      eventFor(
        "evidence.recorded",
        { ...SAMPLES["evidence.recorded"], kind: "justify", outcome: "consistent" },
        2,
      ),
    );
    expect(justified.figures[MOMENT_ID]?.evidence).toBe("explained");
  });

  it("adds a neutral note for a repair or block guard verdict and ignores a pass", () => {
    const passed = run(EMPTY_THREAD, [
      eventFor("guard.flagged", { guardId: "IN-01", verdict: "pass" }, 1),
    ]);
    expect(passed.items).toEqual([]);
    const repaired = run(EMPTY_THREAD, [
      eventFor("guard.flagged", { guardId: "OUT-02", verdict: "repair" }, 1),
    ]);
    expect(findTutor(repaired, TURN_ID)?.notes).toEqual(["reviewed"]);
  });

  it("takes the stance from thread.mode_changed, the person's choice included", () => {
    const inferred = run(EMPTY_THREAD, [
      eventFor("thread.mode_changed", { mode: "debug", source: "inferred", confidence: 0.7 }, 1),
    ]);
    expect(inferred.stance).toEqual({ mode: "debug", source: "inferred" });
    const chosen = reduceThreadEvent(
      inferred,
      eventFor("thread.mode_changed", { mode: "learn", previous: "debug", source: "person" }, 2),
    );
    expect(chosen.stance).toEqual({ mode: "learn", source: "person" });
    expect(chosen.items).toBe(inferred.items);
  });

  it("clears the pinned mark on moment.unpin", () => {
    const data = run(EMPTY_THREAD, [createdEvent(1)]);
    const figure = data.figures[MOMENT_ID];
    if (figure === undefined) throw new Error("figure missing");
    const pinned: ThreadData = { ...data, figures: { [MOMENT_ID]: { ...figure, pinned: true } } };
    const unpinned = reduceThreadEvent(
      pinned,
      eventFor("moment.unpin", { momentId: MOMENT_ID }, 2),
    );
    expect(unpinned.figures[MOMENT_ID]?.pinned).toBe(false);
  });
});

describe("reduceThreadEvent: a control change opens no tutor turn", () => {
  const gestureDone = (seq: number): SessionEvent =>
    eventFor(
      "turn.completed",
      { awaiting: "learner", reason: "done", degraded: false, evidenceOnly: true },
      seq,
    );

  it("keeps the thinking block of a learner message still waiting for its answer", () => {
    const asked = appendLearnerMessage(EMPTY_THREAD, {
      text: "¿Por qué sube?",
      fromMomentId: null,
      role: "message",
    });
    const data = reduceThreadEvent(asked, gestureDone(1));
    expect(data.items).toEqual(asked.items);
    expect(threadColumn(data).at(-1)).toEqual({ kind: "thinking", key: "thinking" });
  });

  it("would hide that thinking block if the completion settled a tutor turn", () => {
    const asked = appendLearnerMessage(EMPTY_THREAD, {
      text: "¿Por qué sube?",
      fromMomentId: null,
      role: "message",
    });
    const settled = reduceThreadEvent(
      asked,
      eventFor("turn.completed", { awaiting: "learner", reason: "done", degraded: false }, 1),
    );
    expect(threadColumn(settled).at(-1)).not.toEqual({ kind: "thinking", key: "thinking" });
  });

  it("leaves an empty thread empty", () => {
    const data = reduceThreadEvent(EMPTY_THREAD, gestureDone(1));
    expect(data.items).toEqual([]);
    expect(threadColumn(data)).toEqual([]);
  });
});
