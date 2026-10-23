// A figure as a composer writes it must show on the first aporia_show call: the gate (checkedSpec) finds nothing.
import { beforeAll, describe, expect, it } from "vitest";
import { PIPELINE_AT_NODES, PIPELINE_SAVED } from "./pipeline.fixture.js";
import { ensureRenderers } from "./renderers.js";
import { checkedSpec, problemsText } from "./validate.js";

beforeAll(async () => {
  await ensureRenderers();
});

describe("figures that show on the first call", () => {
  it("shows the saved document pipeline: version 1, custom model without a domain", () => {
    const { spec, problems } = checkedSpec(PIPELINE_SAVED);
    expect(problems).toEqual([]);
    expect(spec).toMatchObject({ version: "2", model: { domain: [0, 1] } });
  });

  it("shows it with callouts at the nodes and 60-90 character notes", () => {
    const items =
      (PIPELINE_AT_NODES["primitives"] as { items?: { sub: string }[] }[])[1]?.items ?? [];
    expect(items.every((it) => it.sub.length >= 60 && it.sub.length <= 90)).toBe(true);
    expect(checkedSpec(PIPELINE_AT_NODES).problems).toEqual([]);
  });

  it("names the valid targets when a callout misses a node", () => {
    const [graph, notes] = PIPELINE_AT_NODES["primitives"] as Record<string, unknown>[];
    const missed = {
      ...PIPELINE_AT_NODES,
      primitives: [
        graph,
        { ...notes, items: [{ n: 1, target: "pipeline.missing", label: "missing" }] },
      ],
    };
    expect(problemsText(checkedSpec(missed).problems)).toContain(
      "primitives[1].items[0].target: graph-nodes 'pipeline' has no 'missing' to point at; valid targets of pipeline: input, parse, validate, normalize, index, output, input-parse,",
    );
  });
});
