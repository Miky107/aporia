import { describe, expect, it } from "vitest";
import { startOtel } from "./sdk.js";
import { createOtelTracer } from "./tracer.js";

describe("createOtelTracer", () => {
  it("returns the work result", async () => {
    const tracer = createOtelTracer("test");
    await expect(tracer.withSpan("op", { turnId: "t1" }, () => Promise.resolve(7))).resolves.toBe(7);
  });

  it("rethrows the failure of the work", async () => {
    const tracer = createOtelTracer("test");
    await expect(
      tracer.withSpan("op", {}, () => Promise.reject(new Error("boom"))),
    ).rejects.toThrow("boom");
  });
});

describe("startOtel", () => {
  it("does nothing when disabled", async () => {
    await expect(startOtel(false).shutdown()).resolves.toBeUndefined();
  });
});
