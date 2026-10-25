// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { browserTextMetrics } from "./text-metrics.js";
import type { StageContext } from "../types.js";
const context: StageContext = {
  width: 400,
  height: 300,
  params: {},
  locale: "en",
  theme: {
    ink: "#111111",
    muted: "#888888",
    accent: "#3388bb",
    tension: "#cc7755",
    background: "#ffffff",
  },
};
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  Reflect.deleteProperty(document, "fonts");
});
function canvasMetrics() {
  vi.stubGlobal("CanvasRenderingContext2D", function CanvasContext(): undefined {
    return undefined;
  });
  const measureText = vi.fn(() => ({
    width: 12,
    actualBoundingBoxLeft: 2,
    actualBoundingBoxRight: 8,
    actualBoundingBoxAscent: 6,
    actualBoundingBoxDescent: 2,
  }));
  const paint = { font: "", direction: "", letterSpacing: "", textAlign: "", measureText };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    paint as unknown as CanvasRenderingContext2D,
  );
  const host = document.createElement("div");
  host.style.fontFamily = '"Review Font", sans-serif';
  document.body.append(host);
  return { host, paint, measureText };
}
it("uses actual glyph bounds and host typography with a bounded in-memory cache", () => {
  const { host, paint, measureText } = canvasMetrics(),
    metrics = required(browserTextMetrics(host, () => {}));
  expect(metrics).toBeDefined();
  const live = metrics.context(context);
  expect(live.measureTextBounds?.("Label", 10)).toEqual({ x: -2, y: 4, width: 10, height: 8 });
  expect(live.measureText?.("Label", 10)).toBe(10);
  expect(measureText).toHaveBeenCalledOnce();
  expect(paint.font).toContain("10px");
  expect(paint.font).toContain("Review Font");
  for (let i = 0; i < 513; i += 1) live.measureTextBounds?.(`Label${String(i)}`, 10);
  live.measureTextBounds?.("Label", 10);
  expect(measureText).toHaveBeenCalledTimes(515);
  metrics.dispose();
});
it("preserves caller metrics and drops owned bounds when a caller replaces only the width function", () => {
  const { host } = canvasMetrics(),
    metrics = required(browserTextMetrics(host, () => {})),
    width = () => 27;
  const supplied = metrics.context({ ...context, measureText: width });
  expect(supplied.measureText).toBe(width);
  expect(supplied.measureTextBounds).toBeUndefined();
  const live = metrics.context(context);
  expect(metrics.context({ ...live, measureText: width }).measureTextBounds).toBeUndefined();
  metrics.dispose();
});
it("refreshes loaded font measurements and releases observers even when fonts finish after disposal", async () => {
  const { host, measureText } = canvasMetrics(),
    events = new EventTarget(),
    repaint = vi.fn();
  let ready: () => void = () => {};
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: Object.assign(events, {
      ready: new Promise<void>((resolve) => {
        ready = resolve;
      }),
    }),
  });
  const metrics = required(browserTextMetrics(host, repaint)),
    live = metrics.context(context);
  live.measureTextBounds?.("Label", 10);
  events.dispatchEvent(new Event("loadingdone"));
  live.measureTextBounds?.("Label", 10);
  expect(repaint).toHaveBeenCalledOnce();
  expect(measureText).toHaveBeenCalledTimes(2);
  metrics.dispose();
  events.dispatchEvent(new Event("loadingdone"));
  ready();
  await Promise.resolve();
  expect(repaint).toHaveBeenCalledOnce();
  Reflect.deleteProperty(document, "fonts");
});

it("invalidates loaded-font and direction changes without waiting for another font download", async () => {
  const { host, paint, measureText } = canvasMetrics(),
    repaint = vi.fn(),
    metrics = required(browserTextMetrics(host, repaint));
  const initial = metrics.context(context);
  initial.measureTextBounds?.("Label", 10);
  host.style.fontFamily = '"Second Font", sans-serif';
  host.style.direction = "rtl";
  const updated = metrics.context(initial);
  updated.measureTextBounds?.("Label", 10);
  expect(measureText).toHaveBeenCalledTimes(2);
  expect(paint.font).toContain("Second Font");
  expect(paint.direction).toBe("rtl");
  host.style.fontWeight = "700";
  await Promise.resolve();
  expect(repaint).toHaveBeenCalled();
  metrics.context(updated).measureTextBounds?.("Label", 10);
  expect(measureText).toHaveBeenCalledTimes(3);
  metrics.dispose();
});

function required<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("Expected browser text measurement support");
  return value;
}
