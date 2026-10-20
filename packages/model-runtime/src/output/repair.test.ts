import { describe, expect, it } from "vitest";
import type { ModelRequest } from "../domain/request.js";
import { repairBlock, withRepair } from "./repair.js";

const req: ModelRequest = {
  model: { modelId: "m", providerModelId: "pm" },
  system: [{ text: "base", cache: true }],
  messages: [{ role: "user", text: "hi" }],
  output: { kind: "text" },
  maxOutputTokens: 10,
  reasoning: "off",
};

describe("repair", () => {
  it("lists each issue on its own line and is not cacheable", () => {
    const block = repairBlock(["(root): bad", "a.b: worse"]);
    expect(block.cache).toBe(false);
    expect(block.text).toContain("- (root): bad\n- a.b: worse");
  });

  it("appends the repair block without mutating the request", () => {
    const next = withRepair(req, ["x: y"]);
    expect(next.system).toHaveLength(2);
    expect(next.system[0]).toBe(req.system[0]);
    expect(next.system[1]?.text).toContain("- x: y");
    expect(req.system).toHaveLength(1);
    expect(next.messages).toBe(req.messages);
  });

  it("handles an empty issue list", () => {
    expect(withRepair(req, []).system).toHaveLength(2);
  });
});
