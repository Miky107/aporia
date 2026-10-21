import { describe, expect, it } from "vitest";

import { createdEvent, eventFor } from "../../test/events";
import { makeMoment, MOMENT_ID, MOMENT_TWO_ID } from "../../test/fixtures";
import type { SessionEvent } from "../session/contracts";
import { reduceThreadEvent } from "./reduceThreadEvent";
import { appendLearnerMessage, EMPTY_THREAD } from "./threadData";
import { mapNodes as nodesOf, stateOf } from "./threadMap";
import { threadColumn } from "./threadScenes";
import type { Figure, LearnerItem, ThreadData } from "./threadTypes";

const DONE = { awaiting: "learner", reason: "done", degraded: false } as const;

function build(...events: SessionEvent[]): ThreadData {
  return events.reduce(reduceThreadEvent, EMPTY_THREAD);
}

function evidence(
  seq: number,
  outcome: "consistent" | "tension",
  kind: "solve" | "justify",
  momentId: string = MOMENT_ID,
): SessionEvent {
  return eventFor(
    "evidence.recorded",
    {
      kcIds: ["kc-1"],
      kind,
      outcome,
      weight: 0.5,
      confidence: 0.8,
      helpLevel: 0,
      itemHash: "h1",
      verifier: "engine",
      momentId,
    },
    seq,
  );
}

function mapNodes(data: ThreadData): ReturnType<typeof nodesOf> {
  return nodesOf(threadColumn(data));
}

function figureOf(data: ThreadData, id: string): Figure {
  const figure = data.figures[id];
  if (figure === undefined) throw new Error(`figure ${id} missing`);
  return figure;
}

const ANSWER: LearnerItem = {
  kind: "learner",
  id: "learner-1",
  text: "Un cuadrado",
  fromMomentId: MOMENT_ID,
  role: "answer",
};

describe("stateOf", () => {
  const figure = figureOf(build(createdEvent(1)), MOMENT_ID);

  it("is seen when nobody has answered and there is no evidence", () => {
    expect(stateOf(figure, null)).toBe("seen");
  });

  it("is practiced once the learner has answered", () => {
    expect(stateOf(figure, ANSWER)).toBe("practiced");
  });

  it("is explained for a consistent justification, even without an answer", () => {
    expect(stateOf({ ...figure, evidence: "explained" }, null)).toBe("explained");
  });

  it("is review for a tension outcome, overriding an answer", () => {
    expect(stateOf({ ...figure, evidence: "review" }, ANSWER)).toBe("review");
  });
});

describe("mapNodes", () => {
  it("lists one node per idea card in column order, with the learner's quote", () => {
    const base = build(createdEvent(1, MOMENT_ID), createdEvent(2, MOMENT_TWO_ID));
    const data = appendLearnerMessage(base, {
      text: "Un cuadrado",
      fromMomentId: MOMENT_TWO_ID,
      role: "answer",
    });
    const nodes = mapNodes(data);
    expect(nodes.map((node) => node.momentId)).toEqual([MOMENT_ID, MOMENT_TWO_ID]);
    expect(nodes[0]).toMatchObject({ state: "seen", quote: null, pinned: false });
    expect(nodes[1]).toMatchObject({ state: "practiced", quote: "Un cuadrado" });
  });

  it("derives review and explained states from evidence recorded on a figure", () => {
    const base = build(createdEvent(1), eventFor("turn.completed", DONE, 2));
    const tension = reduceThreadEvent(base, evidence(3, "tension", "solve"));
    expect(mapNodes(tension)[0]?.state).toBe("review");
    const explained = reduceThreadEvent(base, evidence(3, "consistent", "justify"));
    expect(mapNodes(explained)[0]?.state).toBe("explained");
  });

  it("rolls a figure of the same idea into its card's node, taking its latest evidence", () => {
    const child = { ...makeMoment(MOMENT_TWO_ID, 2, "Más rectángulos"), parentMomentId: MOMENT_ID };
    const data = build(
      createdEvent(1, MOMENT_ID),
      eventFor("moment.created", child, 2),
      eventFor("turn.completed", DONE, 3),
      evidence(4, "consistent", "solve", MOMENT_ID),
      evidence(5, "tension", "solve", MOMENT_TWO_ID),
    );
    expect(mapNodes(data)).toEqual([
      {
        momentId: MOMENT_ID,
        figNumber: 1,
        title: "Figura 1",
        state: "review",
        quote: null,
        pinned: false,
        current: true,
      },
    ]);
  });

  it("is empty before any figure exists", () => {
    expect(mapNodes(EMPTY_THREAD)).toEqual([]);
  });
});
