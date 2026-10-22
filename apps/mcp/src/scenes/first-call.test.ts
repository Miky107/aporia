// A figure as a composer writes it must show on the first aporia_show call: the gate (checkedSpec) finds nothing.
import { beforeAll, describe, expect, it } from "vitest";
import { MLIR_AT_NODES, MLIR_SAVED } from "./mlir.fixture.js";
import { ensureRenderers } from "./renderers.js";
import { checkedSpec, problemsText } from "./validate.js";

beforeAll(async () => {
  await ensureRenderers();
});

describe("figures that show on the first call", () => {
  it("shows the saved MLIR pipeline: version 1, custom model without a domain", () => {
    const { spec, problems } = checkedSpec(MLIR_SAVED);
    expect(problems).toEqual([]);
    expect(spec).toMatchObject({ version: "2", model: { domain: [0, 1] } });
  });

  it("shows it with callouts at the nodes and 60-90 character notes", () => {
    const items = (MLIR_AT_NODES["primitives"] as { items?: { sub: string }[] }[])[1]?.items ?? [];
    expect(items.every((it) => it.sub.length >= 60 && it.sub.length <= 90)).toBe(true);
    expect(checkedSpec(MLIR_AT_NODES).problems).toEqual([]);
  });

  it("names the valid targets when a callout misses a node", () => {
    const [graph, notes] = MLIR_AT_NODES["primitives"] as Record<string, unknown>[];
    const missed = {
      ...MLIR_AT_NODES,
      primitives: [graph, { ...notes, items: [{ n: 1, target: "mlir.tosa", label: "tosa" }] }],
    };
    expect(problemsText(checkedSpec(missed).problems)).toContain(
      "primitives[1].items[0].target: graph-nodes 'mlir' has no 'tosa' to point at; valid targets of mlir: src, torch, linalg, affine, llvm, cpu, src-torch,",
    );
  });
});
