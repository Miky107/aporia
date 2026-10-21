import type { Attributes, RuntimeSpan, RuntimeTracer } from "@aporia/model-runtime";
import { describe, expect, it } from "vitest";
import { redactingTracer, redactKeys } from "./redact.js";

const KEY = "sk-learner-secret-0001";

describe("redactKeys", () => {
  it("replaces every occurrence of a key and leaves short ones alone", () => {
    expect(redactKeys(`401: ${KEY} rejected (${KEY})`, [KEY])).toBe(
      "401: [redacted] rejected ([redacted])",
    );
    expect(redactKeys("a short abc key", ["abc"])).toBe("a short abc key");
  });
});

describe("redactingTracer", () => {
  it("scrubs string attributes on spans, their updates and their children", () => {
    const seen: Attributes[] = [];
    const span = (): RuntimeSpan => ({
      setAttributes: (attributes) => seen.push(attributes),
      startChild: (_name, attributes) => {
        if (attributes !== undefined) seen.push(attributes);
        return span();
      },
      end: () => undefined,
    });
    const inner: RuntimeTracer = {
      startSpan: (_name, attributes) => {
        if (attributes !== undefined) seen.push(attributes);
        return span();
      },
    };
    const root = redactingTracer(inner, [KEY]).startSpan("task", {
      "error.message": `bad ${KEY}`,
      attempts: 2,
    });
    root.setAttributes({ note: KEY });
    root.startChild("attempt", { detail: `x${KEY}x` }).end("error");
    expect(seen).toEqual([
      { "error.message": "bad [redacted]", attempts: 2 },
      { note: "[redacted]" },
      { detail: "x[redacted]x" },
    ]);
  });
});
