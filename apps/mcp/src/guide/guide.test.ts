import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadLibrary } from "../scenes/library.js";
import { GUIDE_TOPICS, guideTopic } from "./index.js";
import { createPlaybooks } from "./playbooks.js";
import { allPrimitives } from "../scenes/registry.js";
import { MODE_NAMES } from "../domain/types.js";
import { REPRESENTATIONS } from "./representations.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const FLOWS = ["course", "stuck", "explanation", "review", "defense", "urgency"];
const deps = { playbooks: createPlaybooks(ROOT), library: loadLibrary(ROOT) };

describe("guide topics", () => {
  it("answers the illustration and space3d aliases with their representations", () => {
    expect(guideTopic("illustration", deps)).toBe(guideTopic("scenes.device", deps));
    expect(guideTopic("space3d", deps)).toBe(guideTopic("scenes.space", deps));
    expect(guideTopic("scenes.plot", deps)).toBe(guideTopic("scenes.graph", deps));
    expect(guideTopic("scenes.network", deps)).toBe(guideTopic("scenes.structure", deps));
    expect(guideTopic("primitive.graph-nodes", deps)).toContain("Used in scenes.structure");
  });

  it("lists every representation and every flow as a topic", () => {
    for (const rep of REPRESENTATIONS) expect(GUIDE_TOPICS).toContain(`scenes.${rep.id}`);
    for (const flow of FLOWS) expect(GUIDE_TOPICS).toContain(flow);
  });

  it("returns the text of every flow", () => {
    for (const flow of FLOWS) expect(guideTopic(flow, deps)).toBeTruthy();
  });

  it("makes the full playbook available after any mid-project mode change", () => {
    for (const mode of MODE_NAMES) {
      const topic = `mode.${mode}`;
      expect(GUIDE_TOPICS).toContain(topic);
      expect(guideTopic(topic, deps)).toBe(deps.playbooks.mode(mode));
      expect(guideTopic(topic, deps)).toContain("## Steps");
    }
    expect(guideTopic("mode.missing", deps)).toBeUndefined();
  });

  it("names every representation in the scenes overview", () => {
    const overview = guideTopic("scenes", deps) ?? "";
    for (const rep of REPRESENTATIONS) expect(overview).toContain(`\`${rep.id}\``);
  });

  it("opens the scenes overview with the spec anatomy and lists the whole library", () => {
    const overview = guideTopic("scenes", deps) ?? "";
    expect(overview.indexOf("## Spec anatomy")).toBeLessThan(
      overview.indexOf("## Representations"),
    );
    expect(overview).toContain("aporia_show scene=<id> shows it with no composing");
    for (const id of deps.library.keys()) expect(overview).toContain(`\`${id}\``);
  });

  it("shows prop item shapes, never a bare array, and no empty-example fallback", () => {
    const structure = guideTopic("scenes.structure", deps) ?? "";
    expect(structure).toContain(
      "nodes: [{id, accept?, label?, stage?, sub?: string ≤60, tone?, x?, y?}]",
    );
    expect(structure).toContain("edges: [{from, to,");
    for (const rep of REPRESENTATIONS) {
      const text = guideTopic(`scenes.${rep.id}`, deps) ?? "";
      expect(text).not.toContain("none yet");
      expect(text).toContain("API example");
    }
  });

  it("returns undefined for a topic that does not exist", () => {
    expect(guideTopic("no-such-topic", deps)).toBeUndefined();
    expect(guideTopic("scenes.no-such-representation", deps)).toBeUndefined();
  });
});

it.each(allPrimitives())("serves complete catalog metadata for $type", (entry) => {
  const topic = `primitive.${entry.type}`;
  expect(GUIDE_TOPICS).toContain(topic);
  const text = guideTopic(topic, deps) ?? "";
  const block = /```json\n([\s\S]*?)\n```/.exec(text)?.[1];
  expect(JSON.parse(block ?? "null")).toEqual(entry.meta);
});

it("refuses a primitive topic outside the catalog", () => {
  expect(guideTopic("primitive.missing", deps)).toBeUndefined();
});
