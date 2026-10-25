import { describe, expect, it, vi } from "vitest";
import { linkConcepts, namesOf } from "./figure-concepts.js";
import { indexFigure } from "./figures.js";
import { nextLine, nudgesOf, withNext } from "./nudges.js";
import { createProject } from "./project.js";
import { applyRecord } from "./record.js";
import type { FigureVersion, ProjectFile } from "./types.js";

const AT = "2026-10-21T12:00:00.000Z";
const NOW = new Date(AT);

const version = (figure: number, extra: Partial<FigureVersion> = {}): FigureVersion => ({
  figure,
  version: 1,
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

const base = (mode: ProjectFile["mode"] = "learn"): ProjectFile =>
  createProject({ slug: "p", goal: "g", mode, locale: "en" }, AT);

const record = (p: ProjectFile, entries: Parameters<typeof applyRecord>[1]): ProjectFile =>
  applyRecord(p, entries, AT).project;

describe("next-step nudges", () => {
  it("say nothing when nothing is open, and nothing in create mode", () => {
    expect(nextLine(base(), { now: NOW })).toBeUndefined();
    const open = indexFigure(base("create"), version(1, { question: "?" }));
    expect(nudgesOf(open, { now: NOW })).toEqual([]);
  });

  it("offer the open question, then the waiting reveal, skipping the figure the result is about", () => {
    let p = indexFigure(base(), version(1, { question: "?" }));
    expect(nextLine(p, { now: NOW })).toContain("Fig. 1 still waits for a prediction");
    expect(nextLine(p, { now: NOW, except: 1 })).toBeUndefined();
    p = indexFigure(
      p,
      version(2, {
        question: "?",
        prediction: { kind: "value", value: 1, label: "1", provenance: "person", at: AT },
      }),
    );
    expect(nudgesOf(p, { now: NOW })[0]).toContain(
      "Fig. 2 has its prediction; reveal it with aporia_update",
    );
  });

  it("offer an explanation after a reveal until one is recorded", () => {
    let p = indexFigure(base(), version(1, { question: "?", revealed: true }));
    p = record(p, [
      { kind: "prediction", text: "up", quote: "up", provenance: "person", figure: 1 },
    ]);
    expect(nextLine(p, { now: NOW })).toContain("Fig. 1 is revealed with no explanation recorded");
    p = record(p, [
      {
        kind: "evidence",
        text: "it grows",
        provenance: "person",
        concept: "growth",
        evidenceType: "justify",
        figure: 1,
      },
    ]);
    expect(nextLine(p, { now: NOW })).toBeUndefined();
  });

  it("offer a figure for a concept that has none, and a due review, as options", () => {
    let p = record(base(), [{ kind: "concept", text: "tiling", provenance: "aporia" }]);
    const line = nextLine(p, { now: NOW }) ?? "";
    expect(line).toBe(
      "Next, if it fits: concept 'tiling' has no figure yet; show one if the next question is about how it works.",
    );
    expect(withNext("Done.", p, { now: NOW })).toBe(`Done.\n${line}`);
    p = { ...p, concepts: p.concepts.map((c) => ({ ...c, figure: 2, dueAt: AT })) };
    expect(nextLine(p, { now: NOW })).toContain("a review of 'tiling' is due");
  });
});

describe("concept and figure links", () => {
  it("link a concept a record names with a figure, and one a figure act focuses by label", () => {
    let p = record(base(), [{ kind: "concept", text: "tiling", provenance: "aporia", figure: 3 }]);
    expect(p.concepts[0]?.figure).toBe(3);
    p = record(p, [{ kind: "concept", text: "Validate fields", provenance: "aporia" }]);
    const spec = {
      primitives: [{ id: "g", nodes: [{ id: "validate", label: "Validate fields" }] }],
    };
    expect(namesOf("Document pipeline", spec, ["g.validate", "whole"])).toEqual([
      "Document pipeline",
      "validate",
      "Validate fields",
      "whole",
    ]);
    const linked = linkConcepts(p, 5, namesOf("Document pipeline", spec, ["g.validate"]));
    expect(linked.concepts.map((c) => c.figure)).toEqual([3, 5]);
    expect(linkConcepts(linked, 6, ["tiling"])).toBe(linked);
  });
});

it("resolves the active legacy workspace once per rule rather than once per figure", () => {
  const project: ProjectFile = {
    ...base(),
    figures: Array.from({ length: 1000 }, (_, index) => ({
      figure: index + 1,
      latest: 1,
      title: `F${String(index + 1)}`,
      state: "question" as const,
    })),
  };
  const active = vi.fn(() => undefined);
  Object.defineProperty(project, "activeFigure", { get: active });
  expect(nudgesOf(project, { now: NOW })).toEqual([
    "Fig. 1000 still waits for a prediction; ask its question in chat when it fits, then record it",
  ]);
  expect(active.mock.calls.length).toBeLessThanOrEqual(6);
});
