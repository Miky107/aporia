import { describe, expect, it } from "vitest";
import { withBuild } from "./release-version.js";

describe("withBuild", () => {
  it("replaces the patch with the build number", () => {
    expect(withBuild("0.1.0", "42")).toBe("0.1.42");
  });

  it("retains the declared release version without a CI build", () => {
    expect(withBuild("1.3.1", undefined)).toBe("1.3.1");
    expect(withBuild("1.3.1", "")).toBe("1.3.1");
    expect(withBuild("1.3.1", "42")).toBe("1.3.42");
  });

  it("keeps the version without a usable build number", () => {
    expect(withBuild("0.1.0", undefined)).toBe("0.1.0");
    expect(withBuild("0.1.0", "")).toBe("0.1.0");
    expect(withBuild("0.1.0", "abc")).toBe("0.1.0");
    expect(withBuild("0.1.0", "0")).toBe("0.1.0");
  });
});
