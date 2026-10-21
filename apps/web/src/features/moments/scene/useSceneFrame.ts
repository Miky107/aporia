import { useEffect, useState } from "react";

import { advanceFrame, renderFrame } from "./runtime-adapter";
import type { SceneFrame, SceneParams } from "./runtime-adapter";

export interface SceneFrameInput {
  readonly momentId: string;
  /** Memo key together with momentId: the spec only changes when a patch lands. */
  readonly patchSeq: number;
  readonly spec: unknown;
  readonly params: SceneParams;
  readonly width: number;
  readonly reducedMotion: boolean;
}

interface ShownFrame {
  readonly momentId: string;
  readonly frame: SceneFrame;
}

/**
 * The frame for a moment, or undefined until its first render resolves. Renders are asynchronous because the runtime
 * loads its renderers on demand. A frame is recomputed only when the id, patchSeq, params, width or motion preference
 * change, and the previous frame stays on screen until its replacement lands. Consecutive frames of one moment share
 * unchanged subtrees. A frame of another moment is never returned.
 */
export function useSceneFrame(input: SceneFrameInput): SceneFrame | undefined {
  const { momentId, patchSeq, spec, params, width, reducedMotion } = input;
  const [shown, setShown] = useState<ShownFrame | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    void renderFrame(spec, { params, width, reducedMotion }).then((next) => {
      if (cancelled) return;
      setShown((previous) => {
        const before = previous?.momentId === momentId ? previous.frame : undefined;
        return { momentId, frame: advanceFrame(before, next) };
      });
    });
    return () => {
      cancelled = true;
    };
    // spec is determined by (momentId, patchSeq); listing it too keeps standalone use correct.
  }, [momentId, patchSeq, spec, params, width, reducedMotion]);

  return shown?.momentId === momentId ? shown.frame : undefined;
}
