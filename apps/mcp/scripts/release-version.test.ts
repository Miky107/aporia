import { describe, expect, it } from "vitest";
import { assertReleaseIdentity, withBuild } from "./release-version.js";

describe("release publication identity", () => {
  it("accepts the declared version tag without changing its version", () => {
    expect(() => {
      assertReleaseIdentity("2.4.7", "refs/tags/v2.4.7", undefined);
    }).not.toThrow();
  });

  it.each([undefined, "refs/heads/main", "refs/tags/v2.4.6", "refs/tags/v2.4.70"])(
    "rejects publishing a different build under the declared version: %s",
    (ref) => {
      expect(() => {
        assertReleaseIdentity("2.4.7", ref, undefined);
      }).toThrow();
    },
  );

  it("rejects a CI build override that disagrees with the immutable tag", () => {
    expect(() => {
      assertReleaseIdentity("2.4.7", "refs/tags/v2.4.7", "99");
    }).toThrow();
  });
});

describe("withBuild", () => {
  it("replaces the patch with the build number", () => {
    expect(withBuild("0.1.0", "42")).toBe("0.1.42");
  });

  it("retains the declared release version without a CI build", () => {
    expect(withBuild("0.1.4", undefined)).toBe("0.1.4");
    expect(withBuild("0.1.4", "")).toBe("0.1.4");
    expect(withBuild("0.1.4", "42")).toBe("0.1.42");
  });

  it("keeps the version without a usable build number", () => {
    expect(withBuild("0.1.0", undefined)).toBe("0.1.0");
    expect(withBuild("0.1.0", "")).toBe("0.1.0");
    expect(withBuild("0.1.0", "abc")).toBe("0.1.0");
    expect(withBuild("0.1.0", "0")).toBe("0.1.0");
  });
});
