import { describe, expect, it } from "vitest";
import { replyModeFor } from "./reply-mode.js";

describe("replyModeFor", () => {
  it("clarifies an unclear answer", () => {
    expect(replyModeFor("unclear")).toBe("clarify");
  });

  it("follows up when the idea is missing or only partly there", () => {
    expect(replyModeFor("none")).toBe("follow_up");
    expect(replyModeFor("partial")).toBe("follow_up");
  });

  it("moves on when the idea is there", () => {
    expect(replyModeFor("full")).toBe("move_on");
  });
});
