import { expect, it } from "vitest";
import {
  firstChange,
  flapNote,
  historyOf,
  lastSwitch,
  modeOfId,
  modesUsed,
  switchMode,
  timelineText,
} from "./modes.js";
import { createProject } from "./project.js";
import { applyRecord } from "./record.js";
import type { ProjectFile } from "./types.js";

const AT = "2026-10-21T12:00:00.000Z";
const LATER = "2026-10-21T12:05:00.000Z";

const base = (): ProjectFile =>
  createProject(
    { slug: "p", goal: "why does the build fail", mode: "diagnose", locale: "en", modeReason: "x" },
    AT,
  );

const turn = (p: ProjectFile, mode: ProjectFile["mode"], reason: string): ProjectFile =>
  applyRecord(p, [{ kind: "mode", mode, text: reason, quote: "q", provenance: "person" }], LATER)
    .project;

it("starts with the mode and its reason, and counts no turn yet", () => {
  const p = base();
  expect(p.modeHistory).toEqual([{ mode: "diagnose", at: AT, reason: "x", seq: 0, turn: 0 }]);
  expect(p.turns).toBe(0);
  expect(lastSwitch(p)).toBeUndefined();
});

it("gives an older project without a timeline its mode from the start", () => {
  const { modeHistory, ...old } = base();
  expect(modeHistory).toBeDefined();
  expect(historyOf(old)).toEqual([
    firstChange({ mode: "diagnose", reason: "set at the start" }, AT),
  ]);
});

it("appends a switch with where it came from, and ignores a switch to the same mode", () => {
  const p = base();
  expect(switchMode(p, { mode: "diagnose", reason: "same" }, LATER)).toBe(p);
  const next = switchMode(
    p,
    { mode: "learn", reason: "a gap", quote: "what is a closure?" },
    LATER,
  );
  expect(next.mode).toBe("learn");
  expect(lastSwitch(next)).toEqual({
    mode: "learn",
    from: "diagnose",
    at: LATER,
    reason: "a gap",
    quote: "what is a closure?",
    seq: 0,
    turn: 0,
  });
});

it("knows which mode each id was recorded in", () => {
  let p = applyRecord(base(), [{ kind: "symptom", text: "s", provenance: "person" }], AT).project;
  p = turn(p, "learn", "a gap");
  p = applyRecord(p, [{ kind: "claim", text: "c", provenance: "person" }], AT).project;
  const history = historyOf(p);
  expect(modeOfId(history, "n1")).toBe("diagnose");
  expect(modeOfId(history, "n2")).toBe("learn");
  expect(modesUsed(p)).toEqual(["diagnose", "learn"]);
});

it("tells the timeline in one line, with returns", () => {
  let p = turn(base(), "learn", "the gap in closures showed up");
  p = turn(p, "diagnose", "the gap was closed");
  expect(timelineText(p)).toBe(
    'Mode timeline: started diagnosing; switched to learning when the gap in closures showed up ("q"); ' +
      'back to diagnosing when the gap was closed ("q").',
  );
});

it("adds a gentle note only past two switches in three turns", () => {
  let p = turn(base(), "learn", "a");
  p = turn(p, "diagnose", "b");
  expect(flapNote(p)).toBeUndefined();
  p = turn(p, "learn", "c");
  expect(flapNote(p)).toContain("changed 3 times in the last 3 recorded updates");
  const quiet = [1, 2, 3].reduce(
    (acc) => applyRecord(acc, [{ kind: "claim", text: "c", provenance: "person" }], AT).project,
    p,
  );
  expect(flapNote(quiet)).toBeUndefined();
});

it("only confirms new provisional transitions, preserving historical missing quotes", () => {
  const historical = switchMode(base(), { mode: "discover", reason: "legacy reason" }, AT);
  expect(
    switchMode(historical, { mode: "discover", reason: "new reason", quote: "q" }, LATER),
  ).toBe(historical);
  const pending = switchMode(
    base(),
    { mode: "discover", reason: "inferred", provisional: true },
    AT,
  );
  const confirmed = switchMode(
    pending,
    { mode: "discover", reason: "new purpose", quote: "explore" },
    LATER,
  );
  expect(confirmed.modeHistory).toHaveLength(pending.modeHistory?.length ?? 0);
  expect(lastSwitch(confirmed)).toMatchObject({
    reason: "new purpose",
    quote: "explore",
    at: LATER,
  });
  expect(lastSwitch(confirmed)?.provisional).toBeUndefined();
  expect(confirmed.seq).toBe(pending.seq);
});
