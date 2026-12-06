import { describe, expect, it } from "vitest";
import { progressLines } from "./progress.js";
import { createProject } from "./project.js";
import { applyRecord, RecordError, type RecordEntry } from "./record.js";

const AT = "2026-01-01T00:00:00.000Z";
const base = createProject({ slug: "p", goal: "Ohm's law", mode: "learn", locale: "en" }, AT);
const run = (entries: RecordEntry[]) => applyRecord(base, entries, AT);

describe("applyRecord concepts and evidence", () => {
  it("records what happened to a concept with its quote and node id", () => {
    const r = run([
      {
        kind: "concept",
        text: "Ohm's law",
        provenance: "person",
        status: "self-explained",
        assistance: "unknown",
        quote: "the current drops",
      },
    ]);
    expect(r.project.concepts[0]).toMatchObject({ quote: "the current drops" });
    expect(r.project.concepts[0]?.events).toEqual([
      { event: "self-explained", at: AT, node: "n2", quote: "the current drops" },
    ]);
    expect(r.created).toHaveLength(2);
  });

  it("records typed evidence without scheduling anything", () => {
    const r = run([
      {
        kind: "evidence",
        text: "explained why",
        provenance: "person",
        concept: "Ohm",
        evidenceType: "justify",
      },
    ]);
    expect(r.project.concepts[0]?.evidence[0]?.type).toBe("justify");
    expect(r.project.concepts[0]).not.toHaveProperty("dueAt");
  });

  it("returns figure predictions with the literal quote and the number the person gave", () => {
    const r = run([
      {
        kind: "prediction",
        text: "goes up",
        quote: "I think it goes up",
        provenance: "person",
        figure: 1,
      },
      {
        kind: "prediction",
        text: "about 3",
        quote: "3",
        provenance: "person",
        figure: 2,
        value: 3,
      },
    ]);
    expect(r.predictions).toEqual([
      { figure: 1, label: "I think it goes up" },
      { figure: 2, label: "3", value: 3 },
    ]);
  });
});

describe("applyRecord predictions", () => {
  it("refuses a prediction without figure, without a literal quote, or not the person's", () => {
    const entry: RecordEntry = {
      kind: "prediction",
      text: "goes up",
      quote: "it goes up",
      provenance: "person",
      figure: 1,
    };
    expect(() => run([{ ...entry, figure: undefined }])).toThrow(/needs figure/);
    expect(() => run([{ ...entry, quote: undefined }])).toThrow(/needs quote/);
    expect(() => run([{ ...entry, provenance: "aporia" }])).toThrow(RecordError);
  });
});

describe("applyRecord prediction confidence", () => {
  const predicted: RecordEntry = {
    kind: "prediction",
    text: "goes up",
    quote: "I'm fairly sure it goes up",
    provenance: "person",
    figure: 1,
    concept: "Ohm",
  };

  it("keeps the confidence the person stated on the node and on the concept's event", () => {
    const r = run([{ ...predicted, confidence: "medium" }]);
    expect(r.project.nodes[0]).toMatchObject({ kind: "prediction", confidence: "medium" });
    expect(r.project.concepts[0]?.events[0]).toMatchObject({
      event: "predicted",
      node: "n1",
      confidence: "medium",
    });
  });

  it("records nothing about confidence when the person did not state it", () => {
    const r = run([predicted]);
    expect(r.project.nodes[0]).not.toHaveProperty("confidence");
    expect(r.project.concepts[0]?.events[0]).not.toHaveProperty("confidence");
  });

  it("refuses a confidence on anything but a prediction and names the fix", () => {
    const entry: RecordEntry = { kind: "hypothesis", text: "h", provenance: "person" };
    expect(() => run([{ ...entry, confidence: "high" }])).toThrow(
      /only a prediction takes confidence/,
    );
  });

  it("never changes what progress says: it is evidence on the event, not a level", () => {
    const withConfidence = run([{ ...predicted, confidence: "high" }]).project;
    const without = run([predicted]).project;
    expect(progressLines(withConfidence)).toEqual(progressLines(without));
  });
});

describe("applyRecord kind of error", () => {
  const failed: RecordEntry = {
    kind: "prediction",
    text: "thinks current drops when voltage rises",
    quote: "the current should drop",
    provenance: "person",
    figure: 1,
    concept: "Ohm",
  };
  const open = (r: ReturnType<typeof run>) =>
    r.project.concepts[0]?.misconceptions.filter((m) => m.open) ?? [];

  it.each(["wrong_tool", "misconception"] as const)(
    "leaves an open misconception for a %s",
    (errorKind) => {
      const r = run([{ ...failed, errorKind }]);
      expect(r.project.nodes[0]).toMatchObject({ kind: "prediction", errorKind });
      expect(open(r)).toMatchObject([{ id: "m3", text: failed.text, quote: failed.quote }]);
      expect(r.created).toEqual(["n1", "m3"]);
    },
  );

  it.each(["slip", "blank"] as const)("keeps a %s on the node and opens nothing", (errorKind) => {
    const r = run([{ ...failed, errorKind }]);
    expect(r.project.nodes[0]).toMatchObject({ errorKind });
    expect(open(r)).toEqual([]);
  });

  it("takes a kind of error on evidence too", () => {
    const r = run([
      {
        kind: "evidence",
        text: "applied the wrong formula",
        quote: "I used F = ma here",
        provenance: "person",
        concept: "energy",
        evidenceType: "solve",
        errorKind: "wrong_tool",
      },
    ]);
    expect(open(r)).toHaveLength(1);
  });

  it("records no kind of error when none was named", () => {
    const r = run([failed]);
    expect(r.project.nodes[0]).not.toHaveProperty("errorKind");
    expect(open(r)).toEqual([]);
  });

  it("refuses a kind of error that would open a misconception without a concept", () => {
    expect(() => run([{ ...failed, concept: undefined, errorKind: "misconception" }])).toThrow(
      /needs concept/,
    );
    expect(() => run([{ ...failed, concept: undefined, errorKind: "slip" }])).not.toThrow();
  });

  it("refuses a kind of error on anything but a failed prediction or evidence, naming the fix", () => {
    const entry: RecordEntry = { kind: "hypothesis", text: "h", provenance: "person" };
    expect(() => run([{ ...entry, errorKind: "slip" }])).toThrow(
      /only a prediction or evidence takes errorKind/,
    );
  });
});

describe("applyRecord misconceptions and bridges", () => {
  it("opens and closes misconceptions", () => {
    const opened = run([
      { kind: "misconception", text: "R has no effect", provenance: "person", concept: "Ohm" },
    ]);
    const closed = applyRecord(
      opened.project,
      [
        {
          kind: "misconception",
          text: "R has no effect",
          provenance: "person",
          concept: "Ohm",
          status: "closed",
        },
      ],
      AT,
    );
    expect(closed.project.concepts[0]?.misconceptions[0]?.open).toBe(false);
  });

  it("confirms bridges", () => {
    const r = run([
      {
        kind: "bridge",
        text: "energy",
        provenance: "person",
        concept: "energy",
        links: ["physics"],
      },
    ]);
    expect(r.project.bridges[0]).toMatchObject({ concept: "energy", project: "physics" });
  });
});

describe("applyRecord nodes and rejections", () => {
  it("links, supersedes and keeps plain nodes", () => {
    const first = run([{ kind: "hypothesis", text: "h1", provenance: "person" }]);
    const second = applyRecord(
      first.project,
      [
        {
          kind: "hypothesis",
          text: "h2",
          provenance: "person",
          supersedes: "n1",
          links: ["n1"],
          concept: "light",
        },
      ],
      AT,
    );
    expect(second.project.nodes[0]?.supersededBy).toBe("n2");
    expect(second.project.edges).toEqual([{ from: "n2", to: "n1" }]);
    expect(second.project.concepts[0]?.key).toBe("light");
  });

  it.each<[RecordEntry, RegExp]>([
    [{ kind: "evidence", text: "x", provenance: "person" }, /concept/],
    [{ kind: "evidence", text: "x", provenance: "person", concept: "c" }, /evidenceType/],
    [
      { kind: "concept", text: "x", provenance: "person", status: "mastered" },
      /invalid concept event/,
    ],
    [{ kind: "misconception", text: "x", provenance: "person" }, /concept/],
    [{ kind: "bridge", text: "x", provenance: "person", concept: "c" }, /links/],
  ])("rejects %j with an actionable error", (entry, message) => {
    expect(() => run([entry])).toThrow(RecordError);
    expect(() => run([entry])).toThrow(message);
  });
});
