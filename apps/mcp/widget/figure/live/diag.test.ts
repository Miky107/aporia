import { describe, expect, it, vi } from "vitest";
import { DIAG_LIMIT, resultShape, viewDiag } from "./diag.js";

describe("view diagnostics", () => {
  it("send at most the limit, and survive a host that refuses", async () => {
    const callTool = vi.fn(() => Promise.reject(new Error("no tools")));
    const diag = viewDiag({ callTool });
    for (let i = 0; i < DIAG_LIMIT + 5; i += 1) diag("e", "d");
    expect(callTool).toHaveBeenCalledTimes(DIAG_LIMIT);
    expect(callTool).toHaveBeenCalledWith("view_log", { event: "e", detail: "d" });
    await Promise.resolve();
    const throwing = viewDiag({
      callTool: () => {
        throw new Error("sync");
      },
    });
    expect(() => {
      throwing("x");
    }).not.toThrow();
  });

  it("say which parts a tool result carried", () => {
    expect(resultShape({ structuredContent: { project: "p", figure: 3, version: 1 } })).toBe(
      "structuredContent=yes _meta=no isError=false project=p figure=3 version=1",
    );
    expect(resultShape({ _meta: { spec: {}, state: "x" } })).toBe(
      "structuredContent=no _meta={spec,state} isError=false",
    );
  });
});
