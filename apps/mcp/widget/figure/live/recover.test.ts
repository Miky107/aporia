import { describe, expect, it, vi } from "vitest";
import { hintOfInput, readArgs, readBack } from "./recover.js";

describe("reading a figure back", () => {
  it("asks for the exact version or the figure's latest, and for no other figure", () => {
    expect(readArgs({ project: "p", figure: 2, version: 3 })).toEqual({
      project: "p",
      figure: 2,
      version: 3,
    });
    expect(readArgs({ project: "p", figure: 2 })).toEqual({
      project: "p",
      figure: 2,
      version: 1,
      follow: true,
    });
    expect(readArgs({ project: "p" })).toBeUndefined();
    expect(readArgs({})).toBeUndefined();
  });

  it("reads a hint from a tool's arguments", () => {
    expect(hintOfInput({ project: "p", scene: "x" })).toEqual({ project: "p" });
    expect(hintOfInput({ project: "p", figure: 3, reveal: true })).toEqual({
      project: "p",
      figure: 3,
    });
    expect(hintOfInput(undefined)).toBeUndefined();
  });

  it("gives nothing back when the call fails", async () => {
    const port = { callTool: vi.fn(() => Promise.reject(new Error("x"))) };
    expect(await readBack(port, { project: "p", figure: 1 })).toBeUndefined();
    expect(await readBack(port, {})).toBeUndefined();
    expect(port.callTool).toHaveBeenCalledTimes(1);
  });
});
