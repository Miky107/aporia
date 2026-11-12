import { describe, expect, it } from "vitest";
import { MODE_CUES, inferenceText, inferMode, normalize } from "./mode-signals.js";
import { MODE_NAMES } from "./types.js";

describe("inferMode", () => {
  it.each([
    ["Explain this paper", "learn"],
    ["I want to test a hypothesis; now I want to understand this paper", "learn"],
    ["I don't want to formulate a hypothesis; explain this paper to me", "learn"],
    ["Explain this paper; I want to generate new hypotheses", "discover"],
    ["Teach me the mechanism described in this paper", "learn"],
    ["I want to understand the attention paper", "learn"],
    ["I want to study this paper", "learn"],
    ["I understood the paper; now I want to formulate a hypothesis", "discover"],
    ["I no longer want to understand the paper, I want to generate new ideas", "discover"],
    ["I want to understand this hypothesis", "learn"],
    ["I want to understand the photonics paper", "learn"],
    ["I want to understand why my SQL query fails", "diagnose"],
    ["I want to understand Riemann sums", "learn"],
    ["I want to learn how a transistor works", "learn"],
    ["Why does my build fail in CI?", "diagnose"],
    ["TypeError: cannot read properties of undefined (reading 'map')", "diagnose"],
    ["my tests keep failing after the upgrade", "diagnose"],
    ["My plant is not doing well, it has strange symptoms", "diagnose"],
    ["Which question is worth investigating in transport?", "discover"],
    ["Is this idea new? I read a paper on sparse attention", "discover"],
    ["I have a vague idea for a ghost story", "create"],
    ["I want to write a short story about my grandmother", "create"],
    ["I want to design an actuator that throws balls 5 m", "build"],
    ["The shelf must meet a requirement of 20 kg", "build"],
  ] as const)("reads %s as %s", (goal, mode) => {
    expect(inferMode(goal).mode).toBe(mode);
  });

  it("falls back to learn when nothing matches, and says so", () => {
    const inferred = inferMode("the tides");
    expect(inferred).toEqual({ mode: "learn", signal: "no signal matched; learn is the default" });
    expect(inferenceText(inferred)).toContain("learn is the default");
  });

  it("keeps the history of Rome out of create, and names the words that chose a mode", () => {
    expect(inferMode("I want to understand the history of Rome").mode).toBe("learn");
    const inferred = inferMode("Why does the login fail?");
    expect(inferenceText(inferred)).toBe(
      'Mode inferred: diagnose, from "fail" (an error, a failure or a symptom).',
    );
  });

  it("normalizes diacritics and case", () => {
    expect(normalize("Why Does the Bézier Curve Fail?")).toBe("why does the bezier curve fail?");
  });

  it("gives the Skill one cue per mode", () => {
    expect(MODE_CUES.map((c) => c.mode).sort()).toEqual([...MODE_NAMES].sort());
  });

  it("routes a result of one's own to interpret to discover", () => {
    expect(inferMode("I ran an A/B test: B has 4.1% vs 3.6%. Is that difference real?").mode).toBe(
      "discover",
    );
    expect(inferMode("is the effect real with this sample size?").mode).toBe("discover");
    expect(inferMode("explain what a p-value is").mode).toBe("learn");
  });
});
