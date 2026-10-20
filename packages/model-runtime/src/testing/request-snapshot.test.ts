import { describe, expect, it } from "vitest";
import type { ModelRequest } from "../domain/request.js";
import { makeRequest } from "../adapters/aisdk/test-fixtures.js";
import { snapshotRequest } from "./request-snapshot.js";

describe("snapshotRequest", () => {
  it("is independent of key order and pretty-printed with sorted keys", () => {
    const a = makeRequest({ temperature: 0.1 });
    const reordered = Object.fromEntries(Object.entries(a).reverse()) as typeof a;
    expect(snapshotRequest(reordered)).toBe(snapshotRequest(a));
    const keys = Object.keys(JSON.parse(snapshotRequest(a)) as object);
    expect(keys).toEqual([...keys].sort());
    expect(snapshotRequest(a)).toContain("\n  ");
  });

  it("drops undefined members and changes with content", () => {
    const withUndefined = { ...makeRequest(), seed: undefined } as unknown as ModelRequest;
    expect(snapshotRequest(withUndefined)).not.toContain("seed");
    expect(snapshotRequest(makeRequest({ seed: 1 }))).not.toBe(snapshotRequest(makeRequest({ seed: 2 })));
  });
});
