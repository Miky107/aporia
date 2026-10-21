import { describe, expect, it } from "vitest";
import { inspectSlowCode, SLOW_CODE_MAX } from "./slow-code.js";

const OK =
  "aporia.register({ load(ctx) { const s = ctx.sdk.svg(ctx.root, ctx.width, ctx.height); s.style.top = '0'; }, update() {} });";

describe("inspectSlowCode", () => {
  it("accepts code that registers itself and stays inside the frame", () => {
    expect(inspectSlowCode(OK)).toEqual({ ok: true });
  });

  it("rejects code that never registers or is too long", () => {
    expect(inspectSlowCode("const a = 1;")).toEqual({
      ok: false,
      errors: ["code never calls aporia.register("],
    });
    const long = inspectSlowCode(OK + " ".repeat(SLOW_CODE_MAX));
    expect(long.ok).toBe(false);
  });

  it.each([
    "fetch('/x')",
    "new XMLHttpRequest()",
    "new WebSocket('x')",
    "eval('1')",
    "new Function('return 1')",
    "Function('x')()",
    "import('x')",
    "document.cookie",
    "localStorage.x",
    "window.open('x')",
    "parent.postMessage(1)",
    "top.location",
    "window.opener",
    "'<script>'",
    "navigator.sendBeacon('x')",
  ])("rejects %s", (snippet) => {
    expect(inspectSlowCode(`${OK}\n${snippet}`).ok).toBe(false);
  });
});
