// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { ASSET_URI_PREFIX } from "../../../src/shared/types.js";
import { assetFile, loadChunk, originOf, sandboxScripts, scriptSource } from "./chunks.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("engine chunks", () => {
  it("has no chunks when the build injected none", async () => {
    expect(assetFile("three")).toBeUndefined();
    expect(await scriptSource("three", { base: "https://cdn.test/a/" })).toBeUndefined();
    expect(await sandboxScripts(["d3"], {})).toBeUndefined();
  });

  it("loads by URL under assetsBase, else reads the asset resource", async () => {
    vi.stubGlobal("__APORIA_ASSETS__", { three: "three-ab12.js", d3: "d3-cd34.js" });
    expect(await scriptSource("three", { base: "https://cdn.test/a" })).toEqual({
      src: "https://cdn.test/a/three-ab12.js",
    });
    const read = vi.fn((uri: string) =>
      Promise.resolve(uri === `${ASSET_URI_PREFIX}d3-cd34.js` ? "var d3={}" : undefined),
    );
    expect(await scriptSource("d3", { read })).toEqual({ text: "var d3={}" });
    expect(await scriptSource("space3d", { read })).toBeUndefined();
  });

  it("runs an inline chunk once and retries one that failed", async () => {
    vi.stubGlobal("__APORIA_ASSETS__", { d3: "d3.js" });
    const read = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockResolvedValue("globalThis.__chunkRan = (globalThis.__chunkRan ?? 0) + 1;");
    expect(await loadChunk("d3", { read })).toBe(false);
    expect(await loadChunk("d3", { read })).toBe(true);
    expect(await loadChunk("d3", { read })).toBe(true);
    expect(read).toHaveBeenCalledTimes(2);
    expect(document.head.querySelectorAll("script")).toHaveLength(1);
  });

  it("gives the sandbox its runtime, the libraries found and the asset origin", async () => {
    vi.stubGlobal("__APORIA_ASSETS__", { three: "three.js" });
    vi.stubGlobal("__APORIA_SANDBOX_RUNTIME__", "/*runtime*/");
    const scripts = await sandboxScripts(["three", "d3"], { base: "https://cdn.test/assets/" });
    expect(scripts).toEqual({
      runtime: { text: "/*runtime*/" },
      libs: { three: { src: "https://cdn.test/assets/three.js" } },
      scriptOrigin: "https://cdn.test",
    });
    expect(originOf("not a url")).toBeUndefined();
  });
});

it("assembles bounded MCP resource parts before executing a library", async () => {
  vi.stubGlobal("__APORIA_ASSETS__", { math: "math.js" });
  vi.stubGlobal("__APORIA_ASSET_PARTS__", { "math.js": ["math-part-0.js", "math-part-1.js"] });
  const read = vi.fn((uri: string) => Promise.resolve(uri.endsWith("0.js") ? "var math=" : "{};"));
  expect(await scriptSource("math", { read })).toEqual({ text: "var math={};" });
  expect(read).toHaveBeenCalledTimes(2);
  expect(await scriptSource("math", { base: "https://assets.test" })).toEqual({
    src: "https://assets.test/math.js",
  });
  read.mockResolvedValueOnce(undefined as unknown as string);
  expect(await scriptSource("math", { read })).toBeUndefined();
});
