import { fontObserver } from "./font-observer.js";
import type { Bounds, StageContext } from "../types.js";
export interface BrowserTextMetrics {
  context(given: StageContext): StageContext;
  dispose(): void;
}
/** Actual host typography without per-label DOM measurement or persistent storage. */
export function browserTextMetrics(
  host: HTMLElement,
  repaint: () => void,
): BrowserTextMetrics | undefined {
  if (typeof host.ownerDocument.defaultView?.CanvasRenderingContext2D !== "function")
    return undefined;
  const canvas = host.ownerDocument.createElement("canvas");
  canvas.width = canvas.height = 1;
  const paint = canvas.getContext("2d");
  return paint ? new HostTextMetrics(host, canvas, paint, repaint) : undefined;
}
class HostTextMetrics implements BrowserTextMetrics {
  private readonly cache = new Map<string, Bounds>();
  private style: CSSStyleDeclaration;
  private signature = "";
  private disposed = false;
  private readonly observer;
  private readonly fonts;
  private readonly width = (text: string, size: number): number => this.measure(text, size).width;
  private readonly measure = (text: string, size: number): Bounds => this.bounds(text, size);
  private readonly refresh = (): void => {
    if (this.disposed) return;
    this.syncStyle();
    this.cache.clear();
    this.repaint();
  };
  constructor(
    private readonly host: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly paint: CanvasRenderingContext2D,
    private readonly repaint: () => void,
  ) {
    this.style = this.computedStyle();
    this.observer = fontObserver(host, () => {
      if (!this.disposed && this.syncStyle()) this.repaint();
    });
    this.observer.sync();
    this.syncStyle();
    this.fonts = (host.ownerDocument as { fonts?: FontFaceSet }).fonts;
    this.fonts?.addEventListener("loadingdone", this.refresh);
    void this.fonts?.ready.then(this.refresh);
  }
  context(given: StageContext): StageContext {
    this.canvas.lang = given.locale;
    this.observer.sync();
    this.syncStyle();
    return withMetrics(given, { width: this.width, measure: this.measure });
  }
  dispose(): void {
    this.disposed = true;
    this.fonts?.removeEventListener("loadingdone", this.refresh);
    this.observer.dispose();
    this.cache.clear();
    this.canvas.width = this.canvas.height = 0;
  }
  private computedStyle(): CSSStyleDeclaration {
    return this.host.ownerDocument.defaultView?.getComputedStyle(this.host) ?? this.host.style;
  }
  private syncStyle(): boolean {
    this.style = this.computedStyle();
    const next = fontSignature(this.style, this.canvas.lang);
    if (this.signature === next) return false;
    this.signature = next;
    this.cache.clear();
    return true;
  }
  private bounds(text: string, size: number): Bounds {
    const key = `${String(size)}:${text}`,
      hit = this.cache.get(key);
    if (hit) {
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit;
    }
    this.paint.font = fontOf(this.style, size);
    this.paint.textAlign = "start";
    this.paint.direction = this.style.direction === "rtl" ? "rtl" : "ltr";
    if ("letterSpacing" in this.paint)
      this.paint.letterSpacing =
        this.style.letterSpacing === "normal" ? "0px" : this.style.letterSpacing;
    const box = metricBounds(this.paint.measureText(text), size);
    this.cache.set(key, box);
    if (this.cache.size > 512) this.cache.delete(this.cache.keys().next().value ?? "");
    return box;
  }
}
function fontSignature(style: CSSStyleDeclaration, lang: string): string {
  return [
    style.fontFamily,
    style.fontWeight,
    style.fontStyle,
    style.fontVariant,
    style.direction,
    style.letterSpacing,
    lang,
  ].join("|");
}
function fontOf(style: CSSStyleDeclaration, size: number): string {
  return `${style.fontStyle || "normal"} ${style.fontVariant || "normal"} ${style.fontWeight || "400"} ${String(size)}px ${style.fontFamily || "sans-serif"}`;
}
function metricBounds(metrics: TextMetrics, size: number): Bounds {
  const ink = [
    metrics.actualBoundingBoxLeft,
    metrics.actualBoundingBoxRight,
    metrics.actualBoundingBoxAscent,
    metrics.actualBoundingBoxDescent,
  ];
  return Object.freeze(
    ink.every(Number.isFinite)
      ? {
          x: -metrics.actualBoundingBoxLeft,
          y: size - metrics.actualBoundingBoxAscent,
          width: metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight,
          height: metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent,
        }
      : { x: 0, y: 0, width: metrics.width, height: size * 1.3 },
  );
}
function withMetrics(
  given: StageContext,
  owned: {
    width: (text: string, size: number) => number;
    measure: (text: string, size: number) => Bounds;
  },
): StageContext {
  const { measureText, measureTextBounds, ...rest } = given,
    width = measureText && measureText !== owned.width ? measureText : undefined,
    bounds =
      measureTextBounds && measureTextBounds !== owned.measure ? measureTextBounds : undefined;
  if (width || bounds)
    return {
      ...rest,
      ...(width ? { measureText: width } : {}),
      ...(bounds ? { measureTextBounds: bounds } : {}),
    };
  return { ...rest, measureText: owned.width, measureTextBounds: owned.measure };
}
