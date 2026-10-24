import type { FigureSession } from "../session.js";
import { drawnHeight, fittedHeight, shrinks } from "./fit.js";

interface Stage {
  readonly host: HTMLElement;
  readonly width: () => number;
  readonly setHeight: (height: number) => void;
}

interface Layout {
  readonly resize: (height: number) => void;
  readonly degraded: () => boolean;
}

/** One bounded probe for a diagram that needs more vertical room. */
function recoverHeight(height: number, limit: number, layout: Layout): number {
  if (!layout.degraded() || limit <= height) return height;
  layout.resize(limit);
  if (!layout.degraded()) return limit;
  layout.resize(height);
  return height;
}

/** Tries available room, then returns unused space without degrading a readable drawing. */
export function fitSession(
  session: Pick<FigureSession, "scene" | "resize"> | undefined,
  stage: Stage,
  options: { readonly height: number; readonly maxHeight?: number; readonly spec: unknown },
): number {
  let height = options.height;
  if (!session || !shrinks(options.spec)) return height;
  const resize = (next: number): void => {
    stage.setHeight(next);
    session.resize(stage.width(), next);
  };
  const degraded = (): boolean => session.scene.instance.degradation.rung !== "none";
  const limit = Math.max(height, options.maxHeight ?? height);
  height = recoverHeight(height, limit, { resize, degraded });
  if (degraded()) return height;
  for (let pass = 0; pass < 3; pass += 1) {
    const content = drawnHeight(stage.host);
    if (content === undefined) break;
    const fitted = fittedHeight(height, content);
    if (fitted === height) break;
    resize(fitted);
    if (degraded()) {
      resize(height);
      break;
    }
    height = fitted;
  }
  return height;
}
