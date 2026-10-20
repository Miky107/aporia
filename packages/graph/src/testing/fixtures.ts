import { uuidv5 } from "../ids.js";
import type { MemoryCurriculum } from "../adapters/memory/index.js";
import type { ProjectableEvent } from "../ports/projection.js";

export const LEARNER = uuidv5("learner");
export const THREAD = uuidv5("thread");
export const SESSION = uuidv5("session");
export const CONTRACT = "contract-1";
export const T0 = new Date("2026-03-01T10:00:00Z");

export const kn = (name: string): string => uuidv5(`kn:${name}`);

// A -> B -> C (C depends on B depends on A), D independent. Every concept is in scope.
export function chainCurriculum(): MemoryCurriculum {
  const [a, b, c, d] = ["A", "B", "C", "D"].map(kn) as [string, string, string, string];
  const scope = new Map([
    [a, { authorOrder: 0, mandatory: true, unlocks: 2 }],
    [b, { authorOrder: 1, mandatory: true, unlocks: 1 }],
    [c, { authorOrder: 2, mandatory: false, unlocks: 0 }],
    [d, { authorOrder: 3, mandatory: false, unlocks: 0 }],
  ]);
  return {
    titles: new Map([[a, "Concepto A"], [b, "Concepto B"], [c, "Concepto C"], [d, "Concepto D"]]),
    closure: [
      { descendant: b, ancestor: a, depth: 1 },
      { descendant: c, ancestor: b, depth: 1 },
      { descendant: c, ancestor: a, depth: 2 },
    ],
    scopes: new Map([[CONTRACT, scope]]),
    misconceptions: [{ misconceptionId: uuidv5("misc:1"), conceptId: a, repairedBy: [uuidv5("repair:1")] }],
  };
}

let counter = 0;
export function event(type: string, payload: Record<string, unknown>, at: Date = T0): ProjectableEvent {
  counter += 1;
  return { id: uuidv5(`event:${String(counter)}`), learnerId: LEARNER, threadId: THREAD, sessionId: SESSION, ts: at, type, payload };
}

export const evidenceEvent = (knIds: string[], outcome: string, extra: Record<string, unknown> = {}, at: Date = T0): ProjectableEvent =>
  event("evidence.recorded", { knIds, outcome, kind: "solve", weight: 1, confidence: 1, helpLevel: 0, ...extra }, at);
