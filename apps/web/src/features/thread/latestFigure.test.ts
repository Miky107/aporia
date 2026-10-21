import { describe, expect, it, vi } from "vitest";

import { createdEvent, eventFor } from "../../test/events";
import {
  makeMoment,
  MOMENT_ID,
  MOMENT_TWO_ID,
  NOW,
  SCENE_SPEC,
  SESSION_ID,
  THREAD_ID,
  TURN_ID,
} from "../../test/fixtures";
import { createConversationStore } from "../session/conversation/conversationStore";
import { recoverLatestFigure, withLatestFigure } from "./latestFigure";
import type { LatestFigure } from "./latestFigure";
import { addFigure, appendLearnerMessage, EMPTY_THREAD, findTutor, newFigure } from "./threadData";
import type { RecoveryDeps } from "./threadRecovery";
import { reduceThreadEvent } from "./reduceThreadEvent";
import { cardsOf, threadColumn } from "./threadScenes";
import { createThreadStore, threadDataOf } from "./threadStore";

const LATEST_TURN = "turn-7";

const LATEST: LatestFigure = {
  id: MOMENT_ID,
  threadId: THREAD_ID,
  sessionId: SESSION_ID,
  turnId: LATEST_TURN,
  title: "Rectangles under x²",
  figNumber: 3,
  pinnedName: "My rectangles",
  createdAt: NOW,
  spec: SCENE_SPEC as LatestFigure["spec"],
  userParams: { n: 4, label: "left" },
};

function depsOn(threadId: string | null): RecoveryDeps {
  const conversation = createConversationStore();
  conversation
    .getState()
    .restore({ threadId, sessionId: SESSION_ID, streamUrl: null, clientSeq: 0 });
  return { thread: createThreadStore(), conversation };
}

describe("withLatestFigure", () => {
  it("rebuilds a lost figure as ready, with its control value, under a finished turn", () => {
    const asked = appendLearnerMessage(EMPTY_THREAD, {
      text: "integrals",
      fromMomentId: null,
      role: "message",
    });
    const data = withLatestFigure(asked, LATEST);
    expect(data.figureOrder).toEqual([MOMENT_ID]);
    expect(data.figures[MOMENT_ID]).toMatchObject({
      turnId: LATEST_TURN,
      figNumber: 3,
      status: "ready",
      params: { n: 4 },
      pinned: true,
    });
    expect(findTutor(data, LATEST_TURN)).toMatchObject({
      figureIds: [MOMENT_ID],
      done: true,
      reason: "done",
    });
  });

  it("keeps the figure the device still has, with its later states", () => {
    const kept = addFigure(EMPTY_THREAD, {
      ...newFigure({ ...LATEST, spec: SCENE_SPEC }, LATEST_TURN),
      params: { n: 9 },
    });
    expect(withLatestFigure(kept, LATEST)).toBe(kept);
  });

  it("leaves the turn's own state when the turn is already in the thread", () => {
    const open = addFigure(
      EMPTY_THREAD,
      newFigure({ ...LATEST, id: "other", figNumber: 2, spec: SCENE_SPEC }, LATEST_TURN),
    );
    expect(findTutor(withLatestFigure(open, LATEST), LATEST_TURN)).toMatchObject({
      figureIds: ["other", MOMENT_ID],
      done: false,
    });
  });

  it("changes nothing for a thread without figures or with a scene this client cannot draw", () => {
    expect(withLatestFigure(EMPTY_THREAD, null)).toBe(EMPTY_THREAD);
    const unreadable = { ...LATEST, spec: { version: "1" } as unknown as LatestFigure["spec"] };
    expect(withLatestFigure(EMPTY_THREAD, unreadable)).toBe(EMPTY_THREAD);
  });
});

describe("recoverLatestFigure", () => {
  it("asks for the current thread and puts its newest figure back", async () => {
    const deps = depsOn(THREAD_ID);
    const load = vi.fn(() => Promise.resolve(LATEST));
    await recoverLatestFigure(deps, load);
    expect(load).toHaveBeenCalledWith(THREAD_ID);
    expect(deps.thread.getState().figureOrder).toEqual([MOMENT_ID]);
  });

  it("asks nothing when no thread was restored", async () => {
    const load = vi.fn(() => Promise.resolve(LATEST));
    await recoverLatestFigure(depsOn(null), load);
    expect(load).not.toHaveBeenCalled();
  });

  it("drops the answer when the learner moved to another thread meanwhile", async () => {
    const deps = depsOn(THREAD_ID);
    const load = vi.fn(() => {
      deps.conversation.getState().setThreadId("another-thread");
      return Promise.resolve(LATEST);
    });
    await recoverLatestFigure(deps, load);
    expect(threadDataOf(deps.thread.getState())).toEqual(EMPTY_THREAD);
  });

  it("keeps the saved thread when the server cannot answer", async () => {
    const deps = depsOn(THREAD_ID);
    await expect(
      recoverLatestFigure(deps, () => Promise.reject(new Error("offline"))),
    ).resolves.toBeUndefined();
    expect(threadDataOf(deps.thread.getState())).toEqual(EMPTY_THREAD);
  });
});

describe("one figure, one card", () => {
  const DONE = { awaiting: "learner", reason: "done", degraded: false } as const;
  /** A figure turn as streamed: moment.created carries the tutor's id, figure 1. */
  const streamed = [createdEvent(1), eventFor("turn.completed", DONE, 2)].reduce(
    reduceThreadEvent,
    EMPTY_THREAD,
  );
  const figuresOf = (data: ReturnType<typeof threadDataOf>) =>
    cardsOf(threadColumn(data)).map((card) => card.figures.map((figure) => figure.momentId));

  it("does not add the stored copy of a streamed figure under the id the server gave it", () => {
    const stored: LatestFigure = { ...LATEST, id: MOMENT_TWO_ID, turnId: TURN_ID, figNumber: 1 };
    const recovered = withLatestFigure(streamed, stored);
    expect(recovered).toBe(streamed);
    expect(figuresOf(recovered)).toEqual([[MOMENT_ID]]);
  });

  it("puts a recomposed figure in the card it redraws instead of a new one", () => {
    const redraw = eventFor("moment.created", makeMoment(MOMENT_TWO_ID, 1, "Figura 1"), 3);
    const recomposed = reduceThreadEvent(streamed, redraw);
    expect(recomposed.figureOrder).toEqual([MOMENT_TWO_ID]);
    expect(recomposed.figures[MOMENT_ID]).toBeUndefined();
    expect(findTutor(recomposed, TURN_ID)?.figureIds).toEqual([MOMENT_TWO_ID]);
    expect(figuresOf(recomposed)).toEqual([[MOMENT_TWO_ID]]);
  });

  it("ignores a repeated moment.created for the same id", () => {
    const again = eventFor("moment.created", makeMoment(MOMENT_ID, 1, "Figura 1"), 3);
    expect(reduceThreadEvent(streamed, again).figureOrder).toEqual([MOMENT_ID]);
    expect(figuresOf(reduceThreadEvent(streamed, again))).toEqual([[MOMENT_ID]]);
  });
});
