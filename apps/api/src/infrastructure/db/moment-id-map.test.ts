import { describe, expect, it } from "vitest";
import { createMomentIdMap } from "./moment-id-map.js";

describe("moment id map", () => {
  it("maps both ways and reports unknown ids as undefined", () => {
    const map = createMomentIdMap();
    expect(map.has("pub")).toBe(false);
    map.link("pub", "db");
    expect(map.has("pub")).toBe(true);
    expect(map.toDb("pub")).toBe("db");
    expect(map.toPublic("db")).toBe("pub");
    expect(map.toDb("other")).toBeUndefined();
    expect(map.toPublic("other")).toBeUndefined();
  });
});
