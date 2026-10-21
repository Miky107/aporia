import { describe, expect, it } from "vitest";

import { linkTitles, pathConcepts, reachedOf } from "./pathModel";
import { coverage, link, VERSION } from "./testData";

describe("pathConcepts", () => {
  it("follows the path order and skips keys the concept list lacks", () => {
    expect(pathConcepts(VERSION, []).map((concept) => concept.key)).toEqual(["a", "b", "c"]);
  });

  it("names prerequisites by title from the edges that start at each idea", () => {
    const [a, b, c] = pathConcepts(VERSION, []);
    expect(a?.requires).toEqual([]);
    expect(b?.requires).toEqual(["Alpha idea"]);
    expect(c?.requires).toEqual(["Alpha idea", "Beta idea"]);
  });

  it("takes the state from coverage and leaves untouched ideas without one", () => {
    const concepts = pathConcepts(VERSION, [coverage("b", "explained")]);
    expect(concepts.map((concept) => concept.state)).toEqual([null, "explained", null]);
  });
});

describe("reachedOf", () => {
  const AT = "2026-10-19T10:00:00Z";

  it("reads practiced or explained without a solved challenge as understood with help", () => {
    expect(reachedOf(coverage("a", "practiced", { practiced: AT }))).toEqual({
      state: "practiced",
      support: "help",
    });
    expect(reachedOf(coverage("a", "explained", { explained: AT }))).toEqual({
      state: "explained",
      support: "help",
    });
  });

  it("reads a challenge solved without help as solved on one's own, keeping the furthest marker", () => {
    expect(reachedOf(coverage("a", "independent", { explained: AT, independent: AT }))).toEqual({
      state: "explained",
      support: "own",
    });
    expect(reachedOf(coverage("a", "independent", { independent: AT }))).toEqual({
      state: "practiced",
      support: "own",
    });
    expect(reachedOf(coverage("a", "practiced", { independent: AT }))).toEqual({
      state: "practiced",
      support: "own",
    });
  });

  it("adds no support words to an idea only seen or due for review", () => {
    expect(reachedOf(coverage("a", "seen")).support).toBeNull();
    expect(reachedOf(coverage("a", "review", { independent: AT })).support).toBeNull();
  });

  it("carries the support onto the path", () => {
    const concepts = pathConcepts(VERSION, [coverage("a", "independent", { independent: AT })]);
    expect(concepts.map((concept) => concept.support)).toEqual(["own", null, null]);
  });
});

describe("linkTitles", () => {
  const concepts = pathConcepts(VERSION, []);

  it("names both ends when they are concepts of the path", () => {
    expect(linkTitles(link("l", { nodeAId: "a", nodeBId: "c" }), concepts)).toEqual([
      "Alpha idea",
      "Gamma idea",
    ]);
  });

  it("gives up when either end is unknown", () => {
    expect(linkTitles(link("l", { nodeAId: "a" }), concepts)).toBeNull();
  });

  it("prefers the titles the server sent, even for ideas outside the path", () => {
    const named = link("l", {
      nodeAId: "x",
      nodeBId: "c",
      fromTitle: "Limits",
      toTitle: "Gamma (server)",
    });
    expect(linkTitles(named, concepts)).toEqual(["Limits", "Gamma (server)"]);
    expect(
      linkTitles(link("l", { nodeAId: "a", nodeBId: "y", toTitle: "Series" }), concepts),
    ).toEqual(["Alpha idea", "Series"]);
  });
});
