import { memo, useRef } from "react";
import type { ReactNode } from "react";

import { VisuallyHidden } from "../../../design-system";
import type { SceneSpec } from "../../session/contracts";
import { DegradationNotice } from "./DegradationNotice";
import { controlStart, SceneControl } from "./SceneControl";
import { SceneNode } from "./vnodeToReact";
import { useElementWidth } from "./useElementWidth";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";
import { useSceneFrame } from "./useSceneFrame";
import { DEFAULT_SCENE_WIDTH } from "./runtime-adapter";
import type { SceneParams } from "./runtime-adapter";

export interface SceneViewProps {
  readonly momentId: string;
  /** Count of patches applied to `spec`; with momentId it is the render memo key. */
  readonly patchSeq: number;
  readonly spec: SceneSpec;
  /** Control values by param name; missing ones start at the control's lower bound. */
  readonly params: SceneParams;
  readonly onParamChange?: (param: string, value: number) => void;
}

/**
 * One figure: the runtime's vdom painted as keyed SVG, sized to its container, honouring
 * prefers-reduced-motion, with alt text on the svg and a polite readout for the screen reader.
 */
export const SceneView = memo(function SceneView(props: SceneViewProps): ReactNode {
  const { momentId, patchSeq, spec, params, onParamChange } = props;
  const canvas = useRef<HTMLDivElement>(null);
  const width = useElementWidth(canvas, DEFAULT_SCENE_WIDTH);
  const reducedMotion = usePrefersReducedMotion();
  const frame = useSceneFrame({ momentId, patchSeq, spec, params, width, reducedMotion });
  const control = spec.control;
  const live = frame?.live ?? [];

  return (
    <div className="scene-view">
      <div className="scene-view__canvas" ref={canvas}>
        {frame ? <SceneNode node={frame.tree} /> : null}
      </div>
      {live.map((region) => (
        <VisuallyHidden key={region.id} live={region.politeness}>
          {region.text}
        </VisuallyHidden>
      ))}
      {frame ? <DegradationNotice degradation={frame.degradation} /> : null}
      {control && onParamChange ? (
        <SceneControl
          control={control}
          value={params[control.param] ?? controlStart(control)}
          onChange={onParamChange}
        />
      ) : null}
    </div>
  );
});
