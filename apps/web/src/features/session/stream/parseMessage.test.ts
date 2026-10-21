import { describe, expect, it } from "vitest";

import { NOW, MOMENT_ID } from "../../../test/fixtures";
import { isSessionEventName, parseSessionMessage, SESSION_EVENT_NAMES } from "./parseMessage";

function data(extra: Record<string, unknown>, seq = 3): string {
  return JSON.stringify({ schemaVersion: "1", seq, turnId: "turn-1", ts: NOW, ...extra });
}

describe("event names", () => {
  it("recognises wire names from the contract", () => {
    expect(isSessionEventName("tutor.delta")).toBe(true);
    expect(isSessionEventName("unknown.event")).toBe(false);
    expect(SESSION_EVENT_NAMES).toContain("moment.created");
  });
});

describe("parseSessionMessage", () => {
  it("returns the envelope and the validated payload", () => {
    expect(parseSessionMessage("tutor.delta", data({ text: "Hola" }))).toEqual({
      name: "tutor.delta",
      seq: 3,
      turnId: "turn-1",
      ts: NOW,
      payload: { text: "Hola" },
    });
  });

  it("returns undefined for an unknown event name", () => {
    expect(parseSessionMessage("unknown.event", data({}))).toBeUndefined();
  });

  it("returns undefined for data that is not JSON", () => {
    expect(parseSessionMessage("tutor.delta", "{not json")).toBeUndefined();
    expect(parseSessionMessage("tutor.delta", undefined)).toBeUndefined();
  });

  it("returns undefined when the envelope is invalid", () => {
    const bad = JSON.stringify({ schemaVersion: "2", seq: 1, turnId: "t", ts: NOW, text: "x" });
    expect(parseSessionMessage("tutor.delta", bad)).toBeUndefined();
  });

  it("returns undefined when the payload is invalid", () => {
    expect(parseSessionMessage("tutor.delta", data({ text: 42 }))).toBeUndefined();
  });

  it("validates moment.created against the moment schema", () => {
    const moment = {
      id: MOMENT_ID,
      threadId: "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
      sessionId: "f47ac10b-58cc-4372-a567-0e02b2c3d479",
      turnId: "turn-1",
      title: "Palabras",
      figNumber: 1,
      spec: {
        version: "1",
        model: { kind: "function", checks: [{ kind: "equals" }] },
        primitives: [{ type: "axis", id: "x-axis" }],
      },
      userParams: {},
      createdAt: NOW,
    };
    const event = parseSessionMessage("moment.created", data(moment));
    expect(event?.name).toBe("moment.created");
    expect(event?.payload).toMatchObject({ id: MOMENT_ID, figNumber: 1 });
  });
});

describe("turnless events", () => {
  it("accepts thread.mode_changed without a turnId, outside any turn", () => {
    const raw = JSON.stringify({
      schemaVersion: "1",
      seq: 4,
      ts: NOW,
      mode: "debug",
      source: "person",
    });
    expect(parseSessionMessage("thread.mode_changed", raw)).toEqual({
      name: "thread.mode_changed",
      seq: 4,
      ts: NOW,
      payload: { mode: "debug", source: "person" },
    });
  });

  it("still requires a turnId on turn events", () => {
    const raw = JSON.stringify({ schemaVersion: "1", seq: 4, ts: NOW, text: "Hola" });
    expect(parseSessionMessage("tutor.delta", raw)).toBeUndefined();
  });
});
