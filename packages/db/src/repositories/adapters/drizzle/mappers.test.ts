import { describe, expect, it } from "vitest";
import { noopCipher } from "../../../crypto/noop-cipher";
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
    title: "Derivatives",
    mode: "learn",
    state: "active",
    contractId: null,
    rootGoalNodeId: null,
    lastMomentId: null,
    experimentArm: "aporia",
    lang: null,
    archivedAt: null,
    engine: null,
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
    createdAt: now,
  };
}

function eventRow(): Parameters<typeof toEvent>[0] {
  return {
    id: "01ARZ3NDEKTSV4RRFFQ69G5FAV",
    learnerId: "l1",
    sessionId: "s1",
    threadId: "t1",
    schemaVersion: 1,
    ts: now,
    type: "turn.user",
    payload: { text: "hello" },
    causationId: null,
  };
}

describe("row mappers", () => {
  it("maps a thread row to the contract shape", () => {
    expect(toThread(threadRow())).toEqual({
      id: "t1",
      title: "Derivatives",
      mode: "learn",
      modeSource: "pending",
      state: "active",
      contractId: null,
      rootGoalNodeId: null,
      lastMomentId: null,
      experimentArm: "aporia",
      lang: null,
      createdAt: now,
      updatedAt: now,
    });
  });

  it("reads who set the mode from the stance in the engine JSON", () => {
    const engine = { state: "orient", stance: { mode: "debug", source: "person", streak: 0 } };
    expect(toThread({ ...threadRow(), mode: "debug", engine }).modeSource).toBe("person");
    expect(toThread({ ...threadRow(), engine: { stance: { source: "nope" } } }).modeSource).toBe(
      "pending",
    );
  });

  it("renames turn_event_id to turnId on moments", async () => {
    const moment = await toMoment(momentRow(), noopCipher, "l1");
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

  it("maps event and consent rows without losing fields", async () => {
    const event = await toEvent(eventRow(), noopCipher);
    const consent = toConsent({
      id: "c1",
      learnerId: "l1",
      kind: "data_for_evals",
      scope: null,
      grantedAt: now,
      revokedAt: null,
    });
    expect(event.payload).toEqual({ text: "hello" });
    expect(consent.kind).toBe("data_for_evals");
  });
});
