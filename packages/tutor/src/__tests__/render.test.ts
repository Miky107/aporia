import { describe, expect, it } from "vitest";
import { recentTurns } from "../context/render.js";

describe("recent turns in a prompt", () => {
  it("marks a tutor line the learner cut short, without a Spanish word of ours", () => {
    const text = recentTurns([
      { role: "learner", text: "What is a limit?" },
      { role: "tutor", text: "A limit is the value a function approaches.", interrupted: true },
    ]);
    expect(text).toBe(
      "Person: What is a limit?\nAporia: A limit is the value a function approaches. [interrupted]",
    );
    expect(text).not.toContain("interrumpido");
  });

  it("leaves a finished tutor line unmarked", () => {
    expect(recentTurns([{ role: "tutor", text: "Look at the figure." }])).toBe(
      "Aporia: Look at the figure.",
    );
  });
});
