import { describe, expect, it } from "vitest";
import { figureEntry, indexFigure, nextFigure, stateOf } from "./figures.js";
import { createProject } from "./project.js";
import type { FigureVersion } from "./types.js";

const AT = "2026-01-01T00:00:00.000Z";
const version = (figure: number, v: number, extra: Partial<FigureVersion> = {}): FigureVersion => ({
  figure,
  version: v,
  title: `F${String(figure)}`,
  spec: {},
  createdAt: AT,
  revealed: false,
  trail: [],
  readouts: [],
  added: [],
  display: "inline",
  ...extra,
});

describe("figures", () => {
  it("derives the state", () => {
    expect(stateOf({ revealed: false })).toBe("exploring");
    expect(stateOf({ revealed: false, question: "?" })).toBe("question");
    expect(
      stateOf({
        revealed: false,
        question: "?",
        prediction: { kind: "direction", value: "up", label: "up", provenance: "person", at: AT },
      }),
    ).toBe("predicted");
    expect(stateOf({ revealed: true, question: "?" })).toBe("exploring");
  });

  it("indexes versions and numbers figures", () => {
    let p = createProject({ slug: "p", goal: "g", mode: "learn", locale: "en" }, AT);
    expect(nextFigure(p)).toBe(1);
    p = indexFigure(p, version(1, 1, { question: "?", library: "lib" }));
    p = indexFigure(p, version(1, 2));
    expect(figureEntry(p, 1)).toMatchObject({ latest: 2, state: "exploring" });
    p = indexFigure(p, version(1, 1, { revealed: true }));
    expect(figureEntry(p, 1)?.latest).toBe(2);
    expect(nextFigure(p)).toBe(2);
  });
});
