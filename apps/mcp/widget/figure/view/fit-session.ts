import type { FigureSession } from "../session.js";
import { drawnHeight, fittedHeight, shrinks } from "./fit.js";

interface Stage {
  readonly host: HTMLElement;
  readonly width: () => number;
  readonly setHeight: (height: number) => void;
}

/** Returns unused vertical space over a bounded number of layout passes. */
export function fitSession(
  session: FigureSession | undefined,
  stage: Stage,
  options: { readonly height: number; readonly spec: unknown },
): number {
  let height = options.height;
  if (!session || !shrinks(options.spec)) return height;
  for (let pass = 0; pass < 3; pass += 1) {
    const content = drawnHeight(stage.host);
    if (content === undefined) break;
    const fitted = fittedHeight(height, content);
    if (fitted === height) break;
    height = fitted;
    stage.setHeight(height);
    session.resize(stage.width(), height);
  }
  return height;
}
