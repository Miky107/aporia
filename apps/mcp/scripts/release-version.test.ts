import { describe, expect, it } from "vitest";
import { withBuild } from "./release-version.js";

describe("withBuild", () => {
  it("replaces the patch with the build number", () => {
    expect(withBuild("0.1.0", "42")).toBe("0.1.42");
  });

  it("keeps the version without a usable build number", () => {
    expect(withBuild("0.1.0", undefined)).toBe("0.1.0");
    expect(withBuild("0.1.0", "")).toBe("0.1.0");
    expect(withBuild("0.1.0", "abc")).toBe("0.1.0");
    expect(withBuild("0.1.0", "0")).toBe("0.1.0");
  });
});
