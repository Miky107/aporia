import { describe, expect, it } from "vitest";
import {
  commitResultOf,
  figureStateOf,
  localizationRead,
  projectOf,
  showMetaOf,
  showStructuredOf,
} from "./tool-result.js";

const ref = { project: "p", figure: 2, version: 1 };
const meta = {
  ...ref,
  spec: { primitives: [] },
  state: "question",
  trail: [],
  added: ["r1"],
  display: "inline",
};

describe("tool results", () => {
  it("reads ShowMeta from _meta, nested or not", () => {
    expect(showMetaOf({ _meta: meta })?.added).toEqual(["r1"]);
    expect(showMetaOf({ _meta: { aporia: meta } })?.figure).toBe(2);
  });

  it("defaults trail, added and display", () => {
    const m = showMetaOf({ _meta: { ...ref, spec: {}, state: "exploring" } });
    expect(m).toMatchObject({
      trail: [],
      added: [],
      display: "inline",
      localization: { locale: "" },
    });
  });

  it("keeps only string translations", () => {
    expect(localizationRead({ locale: "pt", messages: { a: "x", b: 1 } })).toEqual({
      locale: "pt",
      messages: { a: "x" },
    });
    expect(localizationRead("pt")).toEqual({ locale: "" });
  });

  it("rejects errors and malformed meta", () => {
    expect(showMetaOf({ isError: true, _meta: meta })).toBeUndefined();
    expect(showMetaOf({ _meta: { ...meta, state: "done" } })).toBeUndefined();
    expect(showMetaOf({ _meta: { ...meta, figure: "2" } })).toBeUndefined();
    expect(showMetaOf({})).toBeUndefined();
  });

  it("reads the model-visible summary", () => {
    expect(
      showStructuredOf({
        structuredContent: { ...ref, title: "t", state: "question", description: "" },
      })?.title,
    ).toBe("t");
    expect(showStructuredOf({ structuredContent: { ...ref, state: "question" } })).toBeUndefined();
  });

  it("reads figure_commit only when revealed", () => {
    expect(commitResultOf({ structuredContent: { revealed: true, truth: 4 } })).toEqual({
      revealed: true,
      truth: 4,
    });
    expect(commitResultOf({ structuredContent: { revealed: false } })).toBeUndefined();
  });

  it("reads figure_state with title and newer version", () => {
    const r = figureStateOf({
      structuredContent: { ...meta, title: "T", question: "?", newerVersion: 3 },
    });
    expect(r).toMatchObject({ title: "T", question: "?", newerVersion: 3, figure: 2 });
    expect(figureStateOf({ structuredContent: { title: "x" } })).toBeUndefined();
  });

  it("reads a project snapshot and defaults its lists", () => {
    const p = projectOf({ structuredContent: { project: "p", concepts: [] } });
    expect(p?.nodes).toEqual([]);
    expect(projectOf({ structuredContent: { project: "p" } })).toBeUndefined();
  });
});
