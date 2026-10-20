import { describe, expect, it } from "vitest";
import { nodeId, uuidv5 } from "./ids";

describe("deterministic node ids", () => {
  it("matches the RFC 4122 v5 reference vector", () => {
    expect(uuidv5("www.example.com", "6ba7b810-9dad-11d1-80b4-00c04fd430c8")).toBe("2ed6657d-e927-568b-95e1-2665a8aea6a2");
  });

  it("is stable per (event, ordinal) and distinct across ordinals", () => {
    expect(nodeId("EVT", 0)).toBe(nodeId("EVT", 0));
    expect(nodeId("EVT", 0)).not.toBe(nodeId("EVT", 1));
  });
});
