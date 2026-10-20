import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createPartialValidator } from "./partials.js";

describe("createPartialValidator", () => {
  it("accepts everything when there are no stream schemas", () => {
    expect(createPartialValidator(undefined)({ pointer: "/a", value: 1 })).toBe(true);
  });

  it("validates closed subtrees against the matching pattern", () => {
    const check = createPartialValidator({ "/items/*": z.string().min(2), "/title": z.string() });
    expect(check({ pointer: "/items/0", value: "ab" })).toBe(true);
    expect(check({ pointer: "/items/1", value: "a" })).toBe(false);
    expect(check({ pointer: "/title", value: 3 })).toBe(false);
    expect(check({ pointer: "/title", value: "ok" })).toBe(true);
  });

  it("lets unmatched pointers through, including different depths", () => {
    const check = createPartialValidator({ "/items/*": z.string() });
    expect(check({ pointer: "/other", value: 1 })).toBe(true);
    expect(check({ pointer: "/items/0/deep", value: 1 })).toBe(true);
    expect(check({ pointer: "/items", value: 1 })).toBe(true);
  });

  it("decodes RFC 6901 escapes in pointers", () => {
    const check = createPartialValidator({ "/a~1b/*": z.number() });
    expect(check({ pointer: "/a~1b/x", value: "no" })).toBe(false);
    expect(check({ pointer: "/a~1b/x", value: 1 })).toBe(true);
  });

  it("supports a root pattern", () => {
    const check = createPartialValidator({ "": z.object({ a: z.number() }) });
    expect(check({ pointer: "", value: { a: "x" } })).toBe(false);
    expect(check({ pointer: "", value: { a: 1 } })).toBe(true);
  });
});
