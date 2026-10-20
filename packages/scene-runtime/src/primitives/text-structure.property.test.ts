import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { annotatedText } from "./annotated-text/index.js";
import { textFrame } from "./text-frame/index.js";
import { draw, outOfBounds } from "./text-structure.harness.js";
import { placeLabels } from "./timeline/place.js";
import { timeline } from "./timeline/index.js";
import { LABEL_W } from "./timeline/place.js";

const size = fc.record({ width: fc.integer({ min: 120, max: 900 }), height: fc.integer({ min: 60, max: 500 }) });
const word = fc.string({ minLength: 1, maxLength: 12 });

const eventsArb = fc.array(fc.record({ at: fc.integer({ min: -1000, max: 5000 }), label: word }), { minLength: 0, maxLength: 60 }).map((list) =>
  list.map((e, i) => ({ id: `e${String(i)}`, at: e.at, label: e.label })),
);

const textArb = fc.array(fc.stringMatching(/^[a-z]{1,15}$/), { maxLength: 60 }).map((w) => w.join(" "));

describe("bounded, finite drawing", () => {
  it("timeline stays finite and inside its frame", () => {
    fc.assert(
      fc.property(eventsArb, size, fc.option(fc.integer({ min: 0, max: 60 }), { nil: undefined }), (events, { width, height }, pick) => {
        const props = { type: "timeline", id: "tl", events, selected: `e${String(pick ?? 0)}` };
        const { nodes, svg } = draw(timeline, [props], 0, { width, height });
        expect(svg).not.toMatch(/NaN|Infinity/);
        expect(nodes.flatMap((n) => outOfBounds(n, width, height))).toEqual([]);
      }),
      { numRuns: 60 },
    );
  });

  it("timeline labels on one row never overlap", () => {
    fc.assert(
      fc.property(eventsArb, size, (events, { width }) => {
        const items = events.map((event, i) => ({ event, x: 12 + ((i * 37) % 200) + (event.at % 5) }));
        const placed = placeLabels(items, width, 3).filter((p) => p.text !== "");
        for (let r = 0; r < 3; r += 1) {
          const row = placed.filter((p) => p.row === r).map((p) => [p.labelX, p.labelX + p.text.length * LABEL_W] as const);
          row.forEach((span, i) => {
            const next = row[i + 1];
            if (next) expect(span[1]).toBeLessThanOrEqual(next[0] + 1e-9);
          });
        }
      }),
      { numRuns: 60 },
    );
  });

  it("text-frame and annotated-text stay finite and inside the frame", () => {
    const spanArb = fc.array(fc.record({ start: fc.integer({ min: -5, max: 1200 }), end: fc.integer({ min: -5, max: 1200 }), role: fc.constantFrom("a", "b", "c") }), { maxLength: 80 });
    fc.assert(
      fc.property(textArb, spanArb, size, (text, rawSpans, { width, height }) => {
        const spans = rawSpans.map((s, i) => ({ id: `s${String(i)}`, ...s }));
        const links = spans.slice(1).map((s, i) => ({ from: `s${String(i)}`, to: s.id, label: "rel" }));
        const hidden = spans.filter((_, i) => i % 5 === 0).map((s) => s.id);
        const props = [{ type: "text-frame", id: "tf", text }, { type: "annotated-text", id: "at", on: "tf", spans, hidden, links }];
        for (const index of [0, 1]) {
          const { nodes, svg } = draw(index === 0 ? textFrame : annotatedText, props, index, { width, height });
          expect(svg).not.toMatch(/NaN|Infinity/);
          expect(nodes.flatMap((n) => outOfBounds(n, width, height))).toEqual([]);
        }
      }),
      { numRuns: 60 },
    );
  });
});
