import { describe, expect, it } from "vitest";
import { systemClock } from "./clock.js";
import { uuidGenerator } from "./ids.js";
import { noopTracer } from "./noop-tracer.js";

describe("system adapters", () => {
  it("reads the wall clock", () => {
    expect(systemClock.now()).toBeInstanceOf(Date);
  });

  it("generates v4 UUIDs", () => {
    expect(uuidGenerator.next()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u,
    );
  });

  it("runs work with a span handle that accepts attributes", async () => {
    const result = await noopTracer.withSpan("x", {}, (span) => {
      span.setAttribute("k", 1);
      return Promise.resolve("done");
    });
    expect(result).toBe("done");
  });

  it("runs synchronous work and returns its value", () => {
    expect(
      noopTracer.withSpanSync("x", {}, (span) => {
        span.setAttribute("k", "v");
        return 42;
      }),
    ).toBe(42);
  });
});
