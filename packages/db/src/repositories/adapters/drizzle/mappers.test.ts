import { describe, expect, it } from "vitest";
import { toConsent } from "./consent-repository";
import { toEvent } from "./event-repository";
import { toMoment } from "./moment-repository";
import { toSession } from "./session-repository";
import { toThread } from "./thread-repository";

const now = new Date("2026-10-19T12:00:00Z");

function threadRow(): Parameters<typeof toThread>[0] {
  return {
    id: "t1",
    learnerId: "l1",
    title: "Derivadas",
    mode: "learn",
    state: "active",
    contractId: null,
    rootGoalNodeId: null,
    lastMomentId: null,
    experimentArm: "aporia",
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

function momentRow(): Parameters<typeof toMoment>[0] {
  return {
    id: "m1",
    threadId: "t1",
    sessionId: "s1",
    parentMomentId: null,
    turnEventId: "01ARZ3NDEKTSV4RRFFQ69G5FAV",
    figNumber: 1,
    title: "Curva",
    spec: { kind: "plot" },
    userParams: { amplitude: 2 },
    thumbRef: null,
    pinnedName: null,
    createdAt: now,
  };
}

describe("row mappers", () => {
  it("maps a thread row to the contract shape", () => {
    expect(toThread(threadRow())).toEqual({
      id: "t1",
      title: "Derivadas",
      mode: "learn",
      state: "active",
      contractId: null,
      rootGoalNodeId: null,
      lastMomentId: null,
      experimentArm: "aporia",
      createdAt: now,
    });
  });

  it("renames turn_event_id to turnId on moments", () => {
    const moment = toMoment(momentRow());
    expect(moment.turnId).toBe("01ARZ3NDEKTSV4RRFFQ69G5FAV");
    expect(moment.figNumber).toBe(1);
    expect(moment).not.toHaveProperty("turnEventId");
  });

  it("maps session rows without losing fields", () => {
    const session = toSession({
      id: "s1",
      threadId: "t1",
      learnerId: "l1",
      projectId: null,
      contractId: null,
      mode: "learn",
      autonomy: null,
      startedAt: now,
      endedAt: null,
      summary: null,
    });
    expect(session.threadId).toBe("t1");
  });

  it("maps event and consent rows without losing fields", () => {
    const event = toEvent({
      id: "01ARZ3NDEKTSV4RRFFQ69G5FAV",
      sessionId: "s1",
      ts: now,
      type: "turn.user",
      payload: { text: "hola" },
      causationId: null,
    });
    const consent = toConsent({
      id: "c1",
      learnerId: "l1",
      kind: "data_for_evals",
      scope: null,
      grantedAt: now,
      revokedAt: null,
    });
    expect(event.payload).toEqual({ text: "hola" });
    expect(consent.kind).toBe("data_for_evals");
  });
});
