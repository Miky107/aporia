// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { bindHover } from "./hover.js";

function setup() {
  vi.useFakeTimers();
  const host = document.createElement("div");
  host.innerHTML =
    '<svg><g data-id="drawing"><text data-part="a">a</text><text data-part="b">b</text></g></svg>';
  document.body.append(host);
  const [a, b] = Array.from(host.querySelectorAll("text"));
  if (!a || !b) throw new Error("Missing hover marks");
  const show = vi.fn(),
    hide = vi.fn();
  const stop = bindHover(host, () => true, show, hide);
  return { host, a, b, show, hide, stop };
}

function pointer(node: Element, type: string, pointerType = "mouse", relatedTarget?: Element) {
  const event = new MouseEvent(type, { bubbles: true, relatedTarget: relatedTarget ?? null });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  node.dispatchEvent(event);
}

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe("hover intent", () => {
  it("waits over a specific mark and cancels a rapid pass to another mark", () => {
    const { a, b, show, stop } = setup();
    pointer(a, "pointerover");
    vi.advanceTimersByTime(100);
    expect(show).not.toHaveBeenCalled();
    pointer(a, "pointerout", "mouse", b);
    pointer(b, "pointerover");
    vi.advanceTimersByTime(180);
    expect(show).toHaveBeenCalledExactlyOnceWith(b);
    stop();
  });
  it("supports immediate keyboard focus, Escape and leaving for empty space", () => {
    const { host, a, show, hide, stop } = setup();
    pointer(a, "pointerover");
    a.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    expect(show).toHaveBeenCalledExactlyOnceWith(a);
    host.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(hide).toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    expect(show).toHaveBeenCalledTimes(1);
    pointer(a, "pointerover");
    pointer(a, "pointerout", "mouse", host);
    vi.advanceTimersByTime(500);
    expect(show).toHaveBeenCalledTimes(1);
    stop();
  });
  it("does not hover on touch or leave a pending tooltip after disposal", () => {
    const { a, show, stop } = setup();
    pointer(a, "pointerover", "touch");
    vi.advanceTimersByTime(500);
    expect(show).not.toHaveBeenCalled();
    pointer(a, "pointerover");
    stop();
    vi.advanceTimersByTime(500);
    expect(show).not.toHaveBeenCalled();
  });
});
