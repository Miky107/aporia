import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { playbookDelta, switchText } from "./mode-delta.js";
import { MODE_NAMES, type Mode } from "./types.js";

const playbook = (mode: Mode): string =>
  readFileSync(fileURLToPath(new URL(`../../playbooks/modes/${mode}.md`, import.meta.url)), "utf8");

describe("mode delta", () => {
  it("keeps only the stance, the moves and what progress means", () => {
    const text = [
      "# Mode: x",
      "",
      "Core question: why?",
      "Stance: calm.",
      "Typical moves: contrast.",
      "Result: r.",
      "",
      "## Steps",
      "1. long step",
      "## Progress",
      "",
      "Symptoms explained.",
      "## Record",
      "- a",
    ].join("\n");
    expect(playbookDelta(text)).toEqual([
      "Core question: why?",
      "Stance: calm.",
      "Typical moves: contrast.",
      "Progress here: Symptoms explained.",
    ]);
    expect(playbookDelta("Stance: s.")).toEqual(["Stance: s."]);
  });

  it("every mode playbook has a stance, moves and a progress section, far shorter than the playbook", () => {
    for (const mode of MODE_NAMES) {
      const delta = playbookDelta(playbook(mode));
      expect(delta).toHaveLength(4);
      expect(delta.join("\n").length).toBeLessThan(playbook(mode).length / 3);
    }
  });

  it("says the new mode, keeps it internal, and gives its delta", () => {
    const text = switchText(
      { mode: "learn", from: "diagnose", at: "t", reason: "r", seq: 1, turn: 1 },
      playbook,
    );
    expect(text.split("\n")[0]).toBe(
      "Mode is now learn (was diagnose). It is internal: never name it to the person or ask which mode; only your stance changes.",
    );
    expect(text).toContain("Progress here: What happened to each concept");
    expect(text).not.toContain("## Steps");
    expect(text).toContain('aporia_guide topic "mode.learn"');
  });
});
