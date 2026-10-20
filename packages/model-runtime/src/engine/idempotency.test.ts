import { describe, expect, it } from "vitest";
import { block, contractOf } from "./test-fixtures.js";
import { computeIdempotencyKey, computeInputHash } from "./idempotency.js";

const contract = contractOf();
const ctx = { blocks: [block("b1", 1, 10)] };

describe("computeInputHash", () => {
  it("is deterministic and a sha256 hex", () => {
    const a = computeInputHash(contract, { q: "x" }, ctx);
    expect(a).toBe(computeInputHash(contract, { q: "x" }, ctx));
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it("is independent of key order in the input", () => {
    expect(computeInputHash(contract, { a: 1, b: 2 }, ctx)).toBe(computeInputHash(contract, { b: 2, a: 1 }, ctx));
  });

  it.each([
    ["input", contract, { q: "y" }, ctx],
    ["prompt version", { ...contract, promptVersion: 2 }, { q: "x" }, ctx],
    ["template hash", { ...contract, templateHash: "other" }, { q: "x" }, ctx],
    ["task id", { ...contract, taskId: "t.two" }, { q: "x" }, ctx],
    ["context blocks", contract, { q: "x" }, { blocks: [block("b2", 1, 10)] }],
  ] as const)("changes when the %s changes", (_name, c, input, context) => {
    expect(computeInputHash(c, input, context)).not.toBe(computeInputHash(contract, { q: "x" }, ctx));
  });

  it("ignores block text and only uses block hashes", () => {
    const same = { blocks: [{ ...block("b1", 1, 10), text: "changed" }] };
    expect(computeInputHash(contract, { q: "x" }, same)).toBe(computeInputHash(contract, { q: "x" }, ctx));
  });
});

describe("computeIdempotencyKey", () => {
  const h = computeInputHash(contract, { q: "x" }, ctx);

  it("is stable and scoped by session, turn and task", () => {
    const key = computeIdempotencyKey("s", "t", "task", h);
    expect(key).toBe(computeIdempotencyKey("s", "t", "task", h));
    expect(computeIdempotencyKey("s2", "t", "task", h)).not.toBe(key);
    expect(computeIdempotencyKey("s", "t2", "task", h)).not.toBe(key);
    expect(computeIdempotencyKey("s", "t", "task2", h)).not.toBe(key);
    expect(computeIdempotencyKey("s", "t", "task", "z".repeat(64))).not.toBe(key);
  });
});
