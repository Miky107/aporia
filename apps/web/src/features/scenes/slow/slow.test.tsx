import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { parseSandboxMessage, updateNotice } from "./rpc";
import { SANDBOX_CSP, sandboxDocument } from "./sandboxDocument";
import { LOAD_MS, SlowLayerFrame } from "./SlowLayerFrame";

const THEME = {
  ink: "#111",
  muted: "#777",
  accent: "#0a8",
  surface: "#fff",
  line: "#ccc",
  tension: "#c40",
};
const LOAD = {
  model: { kind: "custom" },
  width: 320,
  height: 200,
  reducedMotion: true,
  theme: THEME,
};

/** A fast scene that painted a circle, a line and one named part, and the same figure when it is degraded. */
const SOUND = (
  <div>
    <svg>
      <circle r="4" />
      <line x1="0" y1="0" x2="1" y2="1" />
      <text>Piston</text>
    </svg>
    <p>fast scene</p>
  </div>
);
const DEGRADED = <p data-rung="table">fast scene</p>;
const RICHER = { shapes: 9, texts: 3 };
const POORER = { shapes: 1, texts: 0 };

function mount(onSettled = vi.fn(), fast: ReactNode = SOUND) {
  const view = render(
    <SlowLayerFrame
      code="aporia.register({ load() {} })"
      load={LOAD}
      params={{ k: 1 }}
      onSettled={onSettled}
    >
      {fast}
    </SlowLayerFrame>,
  );
  const frame = view.container.querySelector("iframe") as HTMLIFrameElement;
  const win = frame.contentWindow as Window;
  const post = vi.spyOn(win, "postMessage").mockImplementation(() => undefined);
  const fromFrame = (data: unknown, source: Window | null = win): void => {
    act(() => {
      window.dispatchEvent(new MessageEvent("message", { data, source, origin: "null" }));
    });
  };
  return { view, frame, post, fromFrame, onSettled };
}

describe("slow-layer sandbox document", () => {
  it("forbids every connection and eval, and keeps the code inside its script", () => {
    expect(SANDBOX_CSP).toContain("connect-src 'none'");
    expect(SANDBOX_CSP).not.toContain("unsafe-eval");
    const doc = sandboxDocument('const s = "</script><script>alert(1)</script>";');
    expect(doc.match(/<\/script>/g)).toHaveLength(3);
    expect(doc).toContain("<\\/script>");
  });

  it("accepts only well-formed JSON-RPC from the bootstrap", () => {
    expect(parseSandboxMessage({ jsonrpc: "2.0", method: "ready" })).toEqual({ kind: "ready" });
    expect(parseSandboxMessage({ jsonrpc: "2.0", id: 1, result: { ok: true } })).toEqual({
      kind: "result",
      id: 1,
    });
    expect(
      parseSandboxMessage({
        jsonrpc: "2.0",
        id: 1,
        result: { ok: true, drawn: { shapes: 2, texts: 1 } },
      }),
    ).toEqual({ kind: "result", id: 1, drawn: { shapes: 2, texts: 1 } });
    expect(parseSandboxMessage({ jsonrpc: "2.0", id: null, error: { message: "boom" } })).toEqual({
      kind: "error",
      id: null,
      message: "boom",
    });
    expect(parseSandboxMessage({ method: "ready" })).toBeUndefined();
    expect(parseSandboxMessage("ready")).toBeUndefined();
  });
});

/** The frame's timers are fake in every suite below: the load deadline is one of them. */
function useFakeTimers(): void {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
}

describe("SlowLayerFrame", () => {
  useFakeTimers();

  it("runs the code in an opaque-origin frame and keeps the fast scene until the code answers", () => {
    const { frame, post, fromFrame, onSettled } = mount(vi.fn(), DEGRADED);
    expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
    expect(screen.getByText("fast scene")).toBeVisible();
    fromFrame({ jsonrpc: "2.0", method: "ready" });
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ method: "load", id: 1 }), "*");
    fromFrame({ jsonrpc: "2.0", id: 1, result: { ok: true, drawn: POORER } });
    expect(onSettled).toHaveBeenCalledWith({ ok: true });
    expect(screen.getByText("fast scene")).not.toBeVisible();
    expect(post).toHaveBeenCalledWith(updateNotice({ k: 1 }), "*");
  });

  it("ignores messages from any other window", () => {
    const { post, fromFrame, onSettled } = mount();
    fromFrame({ jsonrpc: "2.0", method: "ready" }, window);
    fromFrame({ jsonrpc: "2.0", id: 1, result: { ok: true } }, window);
    expect(post).not.toHaveBeenCalled();
    expect(onSettled).not.toHaveBeenCalled();
  });

  it("keeps the fast scene and reports why when the code fails or does not answer in time", () => {
    const failing = mount();
    failing.fromFrame({
      jsonrpc: "2.0",
      id: 1,
      error: { code: -32000, message: "the code registered no figure" },
    });
    expect(failing.onSettled).toHaveBeenCalledWith({
      ok: false,
      reason: "the code registered no figure",
    });
    expect(failing.view.container.querySelector("iframe")).toBeNull();
    failing.view.unmount();
    const silent = mount();
    act(() => {
      vi.advanceTimersByTime(LOAD_MS);
    });
    expect(silent.onSettled).toHaveBeenCalledWith({
      ok: false,
      reason: "the slow figure did not draw in time",
    });
    expect(screen.getByText("fast scene")).toBeVisible();
  });

  it("restores the fast scene when the code throws after the swap, reporting it once", () => {
    const { fromFrame, onSettled } = mount();
    fromFrame({ jsonrpc: "2.0", method: "ready" });
    fromFrame({ jsonrpc: "2.0", id: 1, result: { ok: true, drawn: RICHER } });
    fromFrame({ jsonrpc: "2.0", id: null, error: { message: "update failed" } });
    fromFrame({ jsonrpc: "2.0", id: null, error: { message: "again" } });
    expect(onSettled.mock.calls).toEqual([
      [{ ok: true }],
      [{ ok: false, reason: "update failed" }],
    ]);
    expect(screen.getByText("fast scene")).toBeVisible();
  });
});

describe("SlowLayerFrame view choice", () => {
  useFakeTimers();

  it("replaces a sound fast scene only with a strictly richer slow figure", () => {
    const { view, fromFrame, onSettled } = mount();
    fromFrame({ jsonrpc: "2.0", id: 1, result: { ok: true, drawn: RICHER } });
    expect(onSettled).toHaveBeenCalledWith({ ok: true });
    expect(view.container.querySelector(".slow-layer")?.getAttribute("data-phase")).toBe("shown");
    expect(screen.getByText("fast scene")).not.toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("offers a slow figure that is not richer as an alternate view, and never swaps it in silently", () => {
    const { view, frame, post, fromFrame } = mount();
    fromFrame({ jsonrpc: "2.0", method: "ready" });
    fromFrame({ jsonrpc: "2.0", id: 1, result: { ok: true, drawn: POORER } });
    const layer = view.container.querySelector(".slow-layer");
    expect(layer?.getAttribute("data-phase")).toBe("offered");
    expect(screen.getByText("fast scene")).toBeVisible();
    expect(frame.getAttribute("aria-hidden")).toBe("true");
    expect(post).toHaveBeenCalledWith(updateNotice({ k: 1 }), "*");
    const toggle = screen.getByRole("button", { name: "Alternate view" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(toggle);
    expect(layer?.getAttribute("data-view")).toBe("slow");
    expect(screen.getByText("fast scene")).not.toBeVisible();
    expect(frame.getAttribute("aria-hidden")).toBe("false");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(toggle);
    expect(screen.getByText("fast scene")).toBeVisible();
  });

  it("offers it too when the figure does not say what it drew", () => {
    const { view, fromFrame } = mount();
    fromFrame({ jsonrpc: "2.0", id: 1, result: { ok: true } });
    expect(view.container.querySelector(".slow-layer")?.getAttribute("data-phase")).toBe("offered");
    expect(screen.getByText("fast scene")).toBeVisible();
  });

  it("keeps the fast scene and reports a gap when the figure loaded but drew nothing", () => {
    const { view, fromFrame, onSettled } = mount(vi.fn(), DEGRADED);
    fromFrame({ jsonrpc: "2.0", id: 1, result: { ok: true, drawn: { shapes: 0, texts: 0 } } });
    expect(onSettled).toHaveBeenCalledWith({ ok: false, reason: "the slow figure drew nothing" });
    expect(view.container.querySelector("iframe")).toBeNull();
    expect(screen.getByText("fast scene")).toBeVisible();
  });
});
