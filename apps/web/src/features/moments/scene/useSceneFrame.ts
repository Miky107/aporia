import { useMemo, useRef } from "react";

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

/**
 * The frame for a moment, recomputed only when its id, patchSeq, params, width or motion
 * preference change. Consecutive frames of one moment share unchanged subtrees.
 */
export function useSceneFrame(input: SceneFrameInput): SceneFrame {
  const { momentId, patchSeq, spec, params, width, reducedMotion } = input;
  const last = useRef<{ readonly momentId: string; readonly frame: SceneFrame } | null>(null);
  return useMemo(() => {
    const next = renderFrame(spec, { params, width, reducedMotion });
    const previous = last.current?.momentId === momentId ? last.current.frame : undefined;
    const frame = advanceFrame(previous, next);
    last.current = { momentId, frame };
    return frame;
    // spec is determined by (momentId, patchSeq); listing it too keeps standalone use correct.
  }, [momentId, patchSeq, spec, params, width, reducedMotion]);
}
