import { WebGLRenderer } from "three";
import type { Schedule } from "./loop.js";
import type { RenderPort } from "./ports.js";

/** Largest device pixel ratio drawn; beyond 2 the cost grows faster than the visible gain. */
const MAX_PIXEL_RATIO = 2;

/**
 * True when a WebGL2 context can be created. The probe context is lost straight away so it does not hold a slot
 * on the page. Excluded from coverage: it needs a real GPU context.
 */
export function webgl2Supported(): boolean {
  if (typeof document === "undefined") return false;
  const gl = document.createElement("canvas").getContext("webgl2");
  if (gl === null) return false;
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return true;
}

/** WebGL renderer on `canvas`: antialiased, transparent background, pixel ratio capped. */
export function createWebGLRenderer(canvas: HTMLCanvasElement): RenderPort {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  return {
    setSize: (width, height) => {
      renderer.setSize(width, height, false);
    },
    draw: (scene, camera) => {
      renderer.render(scene, camera);
    },
    dispose: () => {
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

/** Schedules a callback on the next animation frame. */
export const browserSchedule: Schedule = (callback) => {
  const id = requestAnimationFrame(callback);
  return () => {
    cancelAnimationFrame(id);
  };
};

/** Reports the element's content size on every change; returns the function that stops reporting. */
export function observeSize(
  host: HTMLElement,
  onSize: (width: number, height: number) => void,
): () => void {
  const observer = new ResizeObserver((entries) => {
    const box = entries[0]?.contentRect;
    if (box !== undefined) onSize(box.width, box.height);
  });
  observer.observe(host);
  return () => {
    observer.disconnect();
  };
}
