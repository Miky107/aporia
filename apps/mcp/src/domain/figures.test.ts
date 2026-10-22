import { describe, expect, it } from "vitest";
import { figureEntry, indexFigure, nextFigure, nextLive, stateOf, withLive } from "./figures.js";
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

  it("advances the display state, keeping what a change leaves out", () => {
    const first = nextLive(undefined, { set: { a: 1 } });
    expect(first).toEqual({ rev: 1, set: { a: 1 } });
    const second = nextLive(first, { focus: ["p.x"] });
    expect(second).toEqual({ rev: 2, set: { a: 1 }, focus: ["p.x"] });
    expect(nextLive(second, { fresh: true })).toEqual({ rev: 3 });
    expect(nextLive(second, { fresh: true, focus: [] })).toEqual({ rev: 3, focus: [] });
  });

  it("keeps the display state when a version is indexed again", () => {
    const project = indexFigure(
      createProject({ slug: "p", goal: "g", mode: "learn", locale: "en" }, AT),
      version(1, 1),
    );
    const live = withLive(project, 1, { rev: 4, focus: ["a"] });
    expect(figureEntry(live, 1)?.live?.rev).toBe(4);
    const next = indexFigure(live, version(1, 2));
    expect(figureEntry(next, 1)?.live).toEqual({ rev: 4, focus: ["a"] });
    expect(figureEntry(next, 1)?.latest).toBe(2);
  });
});

it("keeps earlier parameter values when a later step changes a different parameter", () => {
  expect(nextLive({ rev: 1, set: { x: 2, y: 3 } }, { set: { y: 4 } })).toEqual({
    rev: 2,
    set: { x: 2, y: 4 },
  });
});
