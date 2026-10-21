import { describe, expect, it } from "vitest";
import type { SceneSpec } from "../../contracts.js";
import { validateScene } from "../index.js";
import { catalog, riemannSpec } from "../testing/fixtures.js";
import { FACTS, SOURCES, timelineSpec } from "../testing/grounded-fixtures.js";

const opts = { sources: SOURCES, facts: FACTS };
const rules = (spec: SceneSpec, o: object = opts): string[] =>
  validateScene(spec, catalog, o).violations.map((v) => v.rule);

describe("grounding (version 2 only)", () => {
  it("does not require claims for version 1 figures", () => {
    const v1 = { ...timelineSpec, version: "1" as const, claims: [], citations: [] };
    expect(rules(v1)).not.toContain("ungrounded-claim");
  });

  it("treats an ordinal `at` as a position, not a date", () => {
    expect(
      rules({
        ...timelineSpec,
        claims: [],
        model: { ...timelineSpec.model, data: { events: [{ id: "e1", label: "First", at: "1" }] } },
      }),
    ).not.toContain("ungrounded-claim");
  });

  it("flags dates, quotes and figures in factual props", () => {
    const labels = ["Year 1648", "said “never again”", "about 4500 people", "a 12% rise"];
    for (const label of labels) {
      const spec = {
        ...timelineSpec,
        claims: [],
        primitives: [{ type: "timeline", id: "tl", events: [{ id: "e1", at: "1", label }] }],
      };
      expect(rules(spec), label).toContain("ungrounded-claim");
    }
  });

  it("skips computed values and accepts a primitive-level claim", () => {
    const noData = { ...timelineSpec.model, data: { events: [] } };
    const computed = {
      ...timelineSpec,
      claims: [],
      model: noData,
      primitives: [
        { type: "timeline", id: "tl", events: [{ id: "e1", at: "1", label: "$n 1234" }] },
      ],
    };
    expect(rules(computed)).not.toContain("ungrounded-claim");
    const covered = {
      ...timelineSpec,
      model: noData,
      primitives: [
        { type: "timeline", id: "tl", events: [{ id: "e1", at: "1", label: "Opening 1618" }] },
      ],
    };
    const first = timelineSpec.claims?.[0] as NonNullable<SceneSpec["claims"]>[number];
    expect(rules({ ...covered, claims: [{ ...first, targets: ["tl.events"] }] })).not.toContain(
      "ungrounded-claim",
    );
  });
});

describe("grounding (version 2 only) — claim grounding and citation quotes", () => {
  it("requires a computed claim to carry a parsing expression", () => {
    const claim = {
      id: "k1",
      text: "t",
      kind: "computation" as const,
      targets: ["event:e1"],
      grounding: { mode: "computed" as const, expr: "x +" },
    };
    expect(rules({ ...timelineSpec, claims: [claim] })).toContain("claim-grounding-complete");
    expect(
      rules({
        ...timelineSpec,
        claims: [{ ...claim, grounding: { mode: "computed", expr: "x + 1" } }],
      }),
    ).not.toContain("claim-grounding-complete");
  });

  it("rejects a curated fact absent from the pack, even when no pack is given", () => {
    expect(rules(timelineSpec, {})).toContain("claim-grounding-complete");
  });

  it("skips the quote check when no sources are supplied and normalizes to NFC", () => {
    const bad = {
      ...timelineSpec,
      citations: [{ id: "c1", sourceDocumentId: "doc-1", spanId: "p1-s1", quote: "x" }],
    };
    expect(rules(bad, { facts: FACTS })).not.toContain("citation-quote-in-span");
    const nfd = [
      { sourceDocumentId: "doc-1", spanId: "p1-s1", text: "the cafe\u0301 opened in 1618" },
    ];
    expect(rules(timelineSpec, { sources: nfd, facts: FACTS })).not.toContain(
      "citation-quote-in-span",
    );
  });
});

describe("params and interactions", () => {
  it("resolves $name references to model.params, derived values and state", () => {
    const spec: SceneSpec = {
      ...riemannSpec,
      control: null,
      bindings: [{ param: "n", to: ["riemann.n"] }],
      interaction: [{ kind: "slider", label: "n", sets: "n", range: [1, 8] }],
      model: {
        ...riemannSpec.model,
        expr: "x^2 * $n + $d",
        params: { n: { init: 2, range: [1, 8] }, c: 3 },
        derived: { d: "$n * $c" },
      },
    };
    expect(
      validateScene(spec, catalog).violations.filter((v) => v.rule !== "strict-primitive-props"),
    ).toEqual([]);
  });

  it("orders ranges of interactions and param declarations", () => {
    const spec: SceneSpec = {
      ...timelineSpec,
      interaction: [{ kind: "slider", label: "k", sets: "k", range: [3, 3] }],
      model: { ...timelineSpec.model, params: { k: { init: 1, range: [5, 1] } } },
    };
    expect(
      validateScene(spec, catalog, opts).violations.filter(
        (v) => v.rule === "control-range-ordered",
      ),
    ).toHaveLength(2);
  });

  it("counts the deprecated control and interactions once", () => {
    expect(
      rules({ ...riemannSpec, interaction: [{ kind: "slider", label: "n", sets: "n" }] }),
    ).not.toContain("max-controls");
  });
});
