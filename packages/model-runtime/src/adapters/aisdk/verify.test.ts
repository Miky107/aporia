import { describe, expect, it } from "vitest";
import { verifyAiSdkSpec } from "./verify.js";
import { ADAPTER_VERSION, SUPPORTED_SPEC } from "./versions.js";

describe("verifyAiSdkSpec", () => {
  it("accepts the supported spec", () => {
    expect(verifyAiSdkSpec({ specificationVersion: SUPPORTED_SPEC, provider: "p", modelId: "m" })).toBeUndefined();
  });

  it("describes a mismatch", () => {
    expect(verifyAiSdkSpec({ specificationVersion: "v3", provider: "p", modelId: "m" })).toBe("p/m speaks v3, adapter supports v4");
  });

  it("exposes a version string", () => {
    expect(ADAPTER_VERSION).not.toBe("");
  });
});
