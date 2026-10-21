import { describe, expect, it } from "vitest";

import { THREAD_ID } from "../../test/fixtures";
import { guidedHref } from "./guidedHref";

describe("guidedHref", () => {
  it("deep-links the conversation to the challenge's thread", () => {
    expect(guidedHref(THREAD_ID)).toBe(`/?thread=${THREAD_ID}`);
  });

  it("encodes the thread id", () => {
    expect(guidedHref("a b/c")).toBe("/?thread=a%20b%2Fc");
  });
});
