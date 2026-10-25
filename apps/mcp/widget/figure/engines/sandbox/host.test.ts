// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountSandbox, type SandboxMountOptions } from "./host.js";

const options = (over: Partial<SandboxMountOptions> = {}): SandboxMountOptions => ({
  title: "Pendulum",
  code: "export default () => {}",
  libs: [],
  aspect: 2,
  init: { params: {}, revealed: true, reducedMotion: false, theme: { mode: "dark", tokens: {} } },
  scripts: { runtime: { text: "" }, libs: {} },
  onReadout: () => undefined,
  onSelect: () => undefined,
  onFail: () => undefined,
  ...over,
});

/** A slot the runtime laid out at `width` × `height` (jsdom has no layout). */
function slot(width: number, height: number): HTMLElement {
  const box = document.createElement("div");
  Object.defineProperty(box, "clientWidth", { value: width });
  Object.defineProperty(box, "clientHeight", { value: height });
  document.body.append(box);
  return box;
}

describe("sandbox host", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(): void {}
        disconnect(): void {}
      },
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it("fills the slot the runtime laid out, in an isolated frame that accepts both schemes", () => {
    const handle = mountSandbox(slot(372, 340), options());
    expect(handle.frame.style.height).toBe("340px");
    expect(handle.frame.getAttribute("sandbox")).toBe("allow-scripts");
    expect(handle.frame.title).toBe("Pendulum");
    expect(handle.frame.srcdoc).toContain('<meta name="color-scheme" content="light">');
    handle.dispose();
    expect(handle.frame.isConnected).toBe(false);
  });

  it("takes the aspect while the slot has no height yet", () => {
    const handle = mountSandbox(slot(400, 0), options());
    expect(handle.frame.style.height).toBe("200px");
    handle.dispose();
  });

  it("reports a program it refuses before running it", async () => {
    const onFail = vi.fn();
    const box = slot(400, 200);
    const handle = mountSandbox(box, options({ code: "const x = 1;", onFail }));
    await Promise.resolve();
    expect(onFail).toHaveBeenCalledWith("code has no default export");
    expect(box.contains(handle.frame)).toBe(false);
    handle.dispose();
  });
  it("separates resource loading from the program's startup budget and stops both on disposal", () => {
    vi.useFakeTimers();
    const onFail = vi.fn(),
      handle = mountSandbox(slot(400, 200), options({ onFail, loadMs: 1000, startupMs: 50 }));
    vi.advanceTimersByTime(200);
    expect(onFail).not.toHaveBeenCalled();
    handle.frame.dispatchEvent(new Event("load"));
    vi.advanceTimersByTime(49);
    expect(onFail).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    expect(onFail).toHaveBeenCalledWith("startup timeout");
    handle.dispose();
    const next = mountSandbox(slot(400, 200), options({ onFail }));
    next.dispose();
    vi.advanceTimersByTime(100000);
    expect(onFail).toHaveBeenCalledTimes(1);
  });
});
