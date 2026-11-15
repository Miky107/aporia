import { describe, expect, it } from "vitest";
import { isNonCommittal, isStop, isStoppedNow, supportCount, supportStep } from "./attempts.js";
import { nextLine } from "./nudges.js";
import { createProject } from "./project.js";
import { applyRecord, RecordError, type RecordEntry } from "./record.js";

const AT = "2026-01-01T00:00:00.000Z";
const base = createProject({ slug: "p", goal: "Derivatives", mode: "learn", locale: "es" }, AT);
const run = (entries: RecordEntry[], from = base) => applyRecord(from, entries, AT).project;
const decline = (quote: string): RecordEntry => ({
  kind: "attempt",
  text: "declined",
  provenance: "person",
  status: "declined",
  figure: 1,
  quote,
});
const hint: RecordEntry = {
  kind: "attempt",
  text: "look at row 2",
  provenance: "aporia",
  status: "hint",
  figure: 1,
};

describe("non-committal replies", () => {
  it.each([
    "",
    "  ",
    "?",
    "??",
    "no sé",
    "No lo sé.",
    "ni idea",
    "idk",
    "I don't know",
    "um, no sé la verdad",
  ])("treats %j as committing to nothing", (quote) => {
    expect(isNonCommittal(quote)).toBe(true);
  });
  it.each(["sube", "3", "no sé, creo que se duplica", "I think it goes up", "2x"])(
    "treats %j as a prediction",
    (quote) => {
      expect(isNonCommittal(quote)).toBe(false);
    },
  );
  it("refuses them as predictions and points to a decline", () => {
    const entry: RecordEntry = {
      kind: "prediction",
      text: "?",
      provenance: "person",
      figure: 1,
      quote: "no sé",
    };
    expect(() => run([entry])).toThrow(RecordError);
    expect(() => run([entry])).toThrow(/attempt with status "declined"/);
  });
});

describe("support after declines and hints", () => {
  it("asks again after one decline, then calls for a faded worked example after two", () => {
    const one = run([decline("no sé")]);
    expect(supportStep(supportCount(one, 1))).toBeUndefined();
    const two = run([decline("ni idea")], one);
    expect(supportStep(supportCount(two, 1))).toMatch(/worked example.*fading/);
  });
  it("gives the answer after two hints without progress, and a prediction resets the count", () => {
    const hinted = run([hint, hint]);
    expect(supportStep(supportCount(hinted, 1))).toMatch(
      /give the answer now with its explanation/,
    );
    const moved = run(
      [
        {
          kind: "attempt",
          text: "tries",
          provenance: "person",
          status: "progress",
          figure: 1,
          quote: "sube",
        },
      ],
      hinted,
    );
    expect(supportCount(moved, 1)).toEqual({ declines: 0, hints: 0 });
  });
  it("refuses a hint from the person and a decline without a quote", () => {
    expect(() => run([{ ...hint, provenance: "person" }])).toThrow(/provenance "aporia"/);
    expect(() => run([{ ...decline("x"), quote: undefined }])).toThrow(/quote/);
    expect(() => run([{ ...decline("no sé"), status: "progress" }])).toThrow(/commits to nothing/);
  });
});

describe("stopping", () => {
  it.each(["basta", "ya está", "quiero dejarlo", "I said stop", "stop, please", "Ya basta."])(
    "reads %j as a stop",
    (quote) => {
      expect(isStop(quote)).toBe(true);
    },
  );
  it.each(["no pares", "stop the timer when x hits 0", "para qué sirve"])(
    "does not read %j as a stop",
    (quote) => {
      expect(isStop(quote)).toBe(false);
    },
  );
  it("silences nudges for the turn the person stopped in, and only that turn", () => {
    const open = run([{ kind: "concept", text: "derivada", provenance: "aporia" }]);
    expect(nextLine(open, { now: new Date(AT) })).toBeDefined();
    const quiet = run(
      [{ kind: "attempt", text: "stops", provenance: "person", status: "stopped", quote: "basta" }],
      open,
    );
    expect(isStoppedNow(quiet)).toBe(true);
    expect(nextLine(quiet, { now: new Date(AT) })).toBeUndefined();
    const later = run([{ kind: "question", text: "new", provenance: "person" }], quiet);
    expect(isStoppedNow(later)).toBe(false);
  });
  it("notices a stop quoted in any person entry", () => {
    const p = run([
      { kind: "decision", text: "stops here", provenance: "person", quote: "ya está" },
    ]);
    expect(isStoppedNow(p)).toBe(true);
  });
});
