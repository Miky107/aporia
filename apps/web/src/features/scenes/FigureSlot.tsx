import { useCallback, useRef } from "react";
import type { ReactNode } from "react";

import { t } from "../../i18n/t";
import { changeParam } from "../moments/momentActions";
import { DEFAULT_SCENE_WIDTH, sceneHeight } from "../moments/scene/runtime-adapter";
import { SceneView } from "../moments/scene/SceneView";
import { useElementWidth } from "../moments/scene/useElementWidth";
import { usePrefersReducedMotion } from "../moments/scene/usePrefersReducedMotion";
import type { FigureState } from "../thread/threadScenes";
import { SceneControls } from "./SceneControls";
import { SlowLayer } from "./slow/SlowLayer";
import { TourCaption } from "./TourCaption";
import { focusCss, useReadouts } from "./tourFocus";
import { useStopOnInput, useTour } from "./useTour";
import type { Tour } from "./useTour";

const NO_PARAMS: Readonly<Record<string, number>> = {};

export interface FigureSlotProps {
  readonly state: FigureState;
  /** Shared by every state of one card, so stepping between them transforms the drawing in place. */
  readonly frameKey: string;
  /** Position of the state in the card's history; earlier states render as drawn, without a control. */
  readonly index: number;
  /** The display gate is still checking the spec: the skeleton stays until it passes. */
  readonly checking?: boolean;
}

/**
 * The figure's place in its card: a skeleton while drawing or while the display gate checks it, then the scene with its
 * controls. A figure that cannot be shown whole is omitted by the stage before it gets here. The basis slot is
 * reserved for a later diagram.
 */
export function FigureSlot({
  state,
  frameKey,
  index,
  checking = false,
}: FigureSlotProps): ReactNode {
  const { figure } = state;
  const momentId = figure.momentId;
  const onParamChange = useCallback(
    (param: string, value: number, playback?: boolean) => {
      changeParam({ momentId, param, value }, playback);
    },
    [momentId],
  );
  const drawn = figure.status === "ready" && !checking;
  const live = drawn && state.live;
  const reducedMotion = usePrefersReducedMotion();
  const tour = useTour(live ? state.spec : undefined, onParamChange, reducedMotion);
  const box = useRef<HTMLDivElement>(null);
  useStopOnInput(box, tour.stop, tour.playing);
  const width = useElementWidth(box, DEFAULT_SCENE_WIDTH);
  return (
    <div className="fig" ref={box}>
      {drawn ? (
        <SlowLayer
          sandboxRef={live ? figure.sandboxRef : undefined}
          model={state.spec.model}
          params={figure.params}
          width={width}
          height={sceneHeight(width)}
          reducedMotion={reducedMotion}
          themeFrom={box}
        >
          <SceneView
            momentId={frameKey}
            patchSeq={state.live ? figure.cursor.applied : -1 - index}
            spec={state.spec}
            params={state.live ? figure.params : NO_PARAMS}
          />
        </SlowLayer>
      ) : (
        <FigureSkeleton />
      )}
      {live ? (
        <LiveExtras
          state={state}
          tour={tour}
          box={box}
          reducedMotion={reducedMotion}
          onChange={onParamChange}
        />
      ) : null}
      <div className="fig__basis" data-slot="basis" aria-hidden="true" />
    </div>
  );
}

interface LiveExtrasProps {
  readonly state: FigureState;
  readonly tour: Tour;
  readonly box: { readonly current: HTMLElement | null };
  readonly reducedMotion: boolean;
  readonly onChange: (param: string, value: number, playback?: boolean) => void;
}

/** What only the live figure carries: the narrated piece lit, the states it reads out, the walkthrough and the controls. */
function LiveExtras({ state, tour, box, reducedMotion, onChange }: LiveExtrasProps): ReactNode {
  const readouts = useReadouts(box, state.figure.cursor.applied);
  const focus = tour.steps[tour.index]?.focus ?? "";
  return (
    <>
      {focus === "" ? null : <style>{focusCss(focus)}</style>}
      {readouts.length > 0 ? <Readouts items={readouts} /> : null}
      <TourCaption tour={tour} spec={state.spec} reducedMotion={reducedMotion} />
      <SceneControls spec={state.spec} params={state.figure.params} onChange={onChange} />
    </>
  );
}

/** The states the drawing reads out right now, as quiet chips: the composer's words, never bare numbers. */
function Readouts({ items }: { readonly items: readonly string[] }): ReactNode {
  return (
    <ul className="fig-readouts" aria-label={t("figure.readouts")} aria-live="polite">
      {items.map((text) => (
        <li key={text} className="fig-readouts__chip">
          {text}
        </li>
      ))}
    </ul>
  );
}

function FigureSkeleton(): ReactNode {
  return (
    <div className="fig__drawing">
      <span className="fig__bars" aria-hidden="true" />
      <p className="fig__caption">{t("scene.drawing")}</p>
    </div>
  );
}
