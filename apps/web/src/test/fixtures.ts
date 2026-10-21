import type { Moment, SceneSpec } from "../features/session/contracts";

export const THREAD_ID = "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed";
export const SESSION_ID = "f47ac10b-58cc-4372-a567-0e02b2c3d479";
export const MOMENT_ID = "9f1f6a4e-2c3d-4e5f-8a9b-0c1d2e3f4a5b";
export const NOW = "2026-10-19T10:00:00Z";

export const SCENE_SPEC: SceneSpec = {
  version: "1",
  model: { kind: "function", checks: [{ kind: "equals" }] },
  primitives: [{ type: "axis", id: "x-axis" }],
};

/** A Moment as the server would send it in moment.created (ids are not validated here). */
export function makeMoment(id: string, figNumber: number, title: string): Moment {
  return {
    id,
    threadId: THREAD_ID,
    sessionId: SESSION_ID,
    turnId: "turn-1",
    title,
    figNumber,
    spec: SCENE_SPEC,
    userParams: {},
    createdAt: NOW,
  };
}

export const TURN_ID = "turn-1";
export const MOMENT_TWO_ID = "3c6e0b8a-1d2f-4a3b-9c4d-5e6f7a8b9c0d";

/** The envelope fields every session event carries; spread it next to `name` and `payload`. */
export function envelope(
  seq: number,
  turnId: string = TURN_ID,
): { seq: number; turnId: string; ts: string } {
  return { seq, turnId, ts: NOW };
}
