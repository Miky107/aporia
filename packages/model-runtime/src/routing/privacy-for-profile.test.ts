import { describe, expect, it } from "vitest";
import { privacyForProfile } from "./privacy-for-profile.js";

describe("privacyForProfile", () => {
  it("admits cloud when the profile allows cloud-hosted models", () => {
    expect(privacyForProfile(["local", "cloud"])).toBe("cloud");
    expect(privacyForProfile(["cloud", "zdr"])).toBe("cloud");
  });

  it("admits cloud for zero-data-retention providers", () => {
    expect(privacyForProfile(["zdr"])).toBe("cloud");
  });

  it("is local_only when the profile admits only local models", () => {
    expect(privacyForProfile(["local"])).toBe("local_only");
  });

  it("is local_only when the profile admits nothing", () => {
    expect(privacyForProfile([])).toBe("local_only");
  });
});
