import { describe, expect, it } from "vitest";
import { cleanParams, codeProblem, MAX_CODE_BYTES, readFromSandbox } from "./protocol.js";
import { buildSrcdoc, programScript, sandboxCsp, SETUP_GLOBAL } from "./srcdoc.js";

describe("sandbox protocol", () => {
  it("accepts well-formed messages", () => {
    expect(readFromSandbox({ type: "ready" })).toEqual({ type: "ready" });
    expect(readFromSandbox({ type: "readout", key: "periodo", value: 2.1 })).toEqual({
      type: "readout",
      key: "periodo",
      value: 2.1,
    });
    expect(readFromSandbox({ type: "select", id: "bob" })).toEqual({ type: "select", id: "bob" });
    expect(readFromSandbox({ type: "error", message: "x".repeat(500) })).toMatchObject({
      type: "error",
    });
    expect(readFromSandbox({ type: "error" })).toEqual({ type: "error", message: "error" });
  });

  it("rejects unknown or malformed messages", () => {
    expect(readFromSandbox(null)).toBeUndefined();
    expect(readFromSandbox({ type: "eval", code: "x" })).toBeUndefined();
    expect(readFromSandbox({ type: "toString" })).toBeUndefined();
    expect(readFromSandbox({ type: "readout", key: "", value: 1 })).toBeUndefined();
    expect(readFromSandbox({ type: "readout", key: "k", value: Number.NaN })).toBeUndefined();
    expect(readFromSandbox({ type: "readout", key: "k", value: {} })).toBeUndefined();
    expect(readFromSandbox({ type: "select", id: 3 })).toBeUndefined();
  });

  it("passes only finite numeric params", () => {
    expect(cleanParams({ a: 1, b: Number.POSITIVE_INFINITY, c: "2" })).toEqual({ a: 1 });
  });

  it("refuses oversized programs and programs without a default export", () => {
    expect(codeProblem("export default function setup(ctx) {}")).toBeUndefined();
    expect(codeProblem("function setup() {}")).toBe("code has no default export");
    expect(codeProblem(`export default 1;//${"x".repeat(MAX_CODE_BYTES)}`)).toBe(
      "code exceeds 30 kB",
    );
  });
});

describe("sandbox document", () => {
  it("turns the default export into the setup global", () => {
    expect(programScript("export default function setup(ctx) {}")).toContain(
      `globalThis.${SETUP_GLOBAL} = function setup`,
    );
  });

  it("blocks network and allows only inline scripts and the asset origin", () => {
    expect(sandboxCsp(undefined)).toBe(
      "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'",
    );
    expect(sandboxCsp("https://a.example")).toContain(
      "script-src 'unsafe-inline' https://a.example;",
    );
  });

  it("escapes closing script tags and attribute quotes", () => {
    const html = buildSrcdoc({
      code: 'export default () => { const s = "</script><script>alert(1)"; }',
      runtime: { src: 'https://a.example/rt.js?"x' },
      libs: [{ text: "var THREE = {};" }],
      scriptOrigin: "https://a.example",
    });
    expect(html).not.toContain("</script><script>alert");
    expect(html).toContain('src="https://a.example/rt.js?&quot;x"');
    expect(html.indexOf("var THREE")).toBeLessThan(html.indexOf(SETUP_GLOBAL));
    expect(html.indexOf(SETUP_GLOBAL)).toBeLessThan(html.indexOf("rt.js"));
  });
});

it("accepts finite gesture params and rejects malformed input", () => {
  expect(readFromSandbox({ type: "param", key: "angle", value: 35, settled: true })).toEqual({
    type: "param",
    key: "angle",
    value: 35,
    settled: true,
  });
  for (const value of [NaN, Infinity, "35", null])
    expect(readFromSandbox({ type: "param", key: "angle", value, settled: true })).toBeUndefined();
  expect(readFromSandbox({ type: "param", key: "angle", value: 35 })).toBeUndefined();
});

it("bounds content height messages", () => {
  expect(readFromSandbox({ type: "height", value: 275 })).toEqual({ type: "height", value: 275 });
  expect(readFromSandbox({ type: "height", value: 1800 })).toEqual({ type: "height", value: 1800 });
  for (const value of [-1, 0, NaN, Infinity, 4001, "275"])
    expect(readFromSandbox({ type: "height", value })).toBeUndefined();
});

it("accepts finite camera poses and rejects malformed program state", () => {
  const pose = { position: [1, 2, 3], target: [0, 0, 0] };
  expect(readFromSandbox({ type: "camera", pose })).toEqual({ type: "camera", pose });
  expect(readFromSandbox({ type: "camera", pose: { ...pose, target: [0, 0] } })).toBeUndefined();
  expect(
    readFromSandbox({ type: "camera", pose: { ...pose, position: [Infinity, 0, 0] } }),
  ).toBeUndefined();
});

it("preserves camera roll and radius through the program message boundary", () => {
  const pose = { position: [0, 0, 7], target: [0, 0, 0], quaternion: [0, 0, 1, 0], distance: 7 };
  expect(readFromSandbox({ type: "camera", pose })).toEqual({ type: "camera", pose });
  expect(
    readFromSandbox({ type: "camera", pose: { ...pose, quaternion: [0, 0, 0, 0] } }),
  ).toBeUndefined();
});
