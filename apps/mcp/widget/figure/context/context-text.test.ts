import { describe, expect, it } from "vitest";
import { INITIAL, type FigureModel } from "../state/machine.js";
import { CONTEXT_TRAIL, contextText, trailText } from "./context-text.js";

const base: FigureModel = {
  ...INITIAL,
  phase: "question",
  ref: { project: "p", figure: 2, version: 3 },
  title: "Square",
  question: "How many times?",
};
const readouts = [{ key: "k", label: "times", value: 4, provenance: "computed" as const }];

describe("model context text", () => {
  it("hides readouts and shows the question while asking", () => {
    const text = contextText({ model: base, readouts, a11yText: "A square." });
    expect(text).toContain("Fig. 2 · v3 · Square. State: question.");
    expect(text).toContain("Open question: How many times?");
    expect(text).not.toContain("Readouts");
    expect(text).toContain("What it shows: A square.");
  });

  it("adds prediction, trail, readouts, the shown state, the tapped part and degradation once revealed", () => {
    const model: FigureModel = {
      ...base,
      phase: "exploring",
      prediction: { kind: "value", value: 2, label: "×2", provenance: "person", at: "t" },
      trail: [{ control: "side", value: 3.333, at: "t" }],
    };
    const text = contextText({
      model,
      readouts,
      a11yText: "",
      selected: "acl",
      degraded: "no WebGL",
      shown: "set side = 3; focus acl",
    });
    expect(text).not.toContain("Open question");
    expect(text).toContain("The person's prediction: ×2.");
    expect(text).toContain("What they did: side 3.33.");
    expect(text).toContain("Readouts: times = 4 (computed).");
    expect(text).toContain("Tapped part: acl.");
    expect(text).toContain("Degraded view: no WebGL.");
    expect(text).toContain("Shown as you asked: set side = 3; focus acl.");
  });

  it("marks an older version", () => {
    expect(
      contextText({ model: { ...base, newerVersion: 4 }, readouts: [], a11yText: "" }),
    ).toContain("current is v4");
  });

  it("keeps only the latest trail steps", () => {
    const trail = Array.from({ length: 12 }, (_, i) => ({ control: "s", value: i, at: "t" }));
    expect(trailText(trail).split(" → ")).toHaveLength(CONTEXT_TRAIL);
    expect(trailText([{ control: "dir", value: "up", at: "t" }])).toBe('dir "up"');
  });
});
