import { useRef } from "react";
import type { ReactNode } from "react";

import { AskIcon, PinIcon } from "../../design-system/icons";
import { t } from "../../i18n/t";
import { askFrom } from "../composer/composerFocus";
import { pinMoment } from "../moments/momentActions";
import type { FigureState } from "../thread/threadScenes";
import { FigureSlot } from "./FigureSlot";
import { FigureSteps } from "./FigureSteps";
import type { FigureHistory } from "./useFigureHistory";
import { useFigureGate } from "./useFigureGate";
import "./figure.css";
import "./materials.css";

export interface FigureStageProps {
  readonly frameKey: string;
  readonly history: FigureHistory;
}

/**
 * The card's figure with its caption bar: the figure number the narration refers to, the steps of its history, and the
 * two things a learner can do with it. Actions sit beside the figure they act on. A figure that fails the display gate
 * is not shown at all.
 */
export function FigureStage({ frameKey, history }: FigureStageProps): ReactNode {
  const { states, index, select } = history;
  const state = states[index];
  const firstKey = useRef(state?.key);
  const gate = useFigureGate(state);
  if (state === undefined || gate === "omit") {
    return null;
  }
  const latest = index === states.length - 1;
  return (
    <figure className="stage">
      <div className="stage__frame">
        <FigureSlot
          state={state}
          frameKey={frameKey}
          index={index}
          checking={gate === "checking"}
        />
        {latest && state.key !== firstKey.current ? (
          <span key={state.key} className="stage__flash" aria-hidden="true" />
        ) : null}
      </div>
      <figcaption className="stage__bar">
        <span className="stage__fig">{t("scene.fig", { n: state.figure.figNumber })}</span>
        {states.length > 1 ? (
          <FigureSteps count={states.length} index={index} onSelect={select} />
        ) : null}
        {latest ? null : <span className="stage__earlier">{t("scene.earlier")}</span>}
        <StageActions state={state} />
      </figcaption>
    </figure>
  );
}

function StageActions({ state }: { readonly state: FigureState }): ReactNode {
  const { momentId, figNumber, pinned } = state.figure;
  return (
    <span className="stage__actions">
      <button
        type="button"
        className="stage__ask"
        aria-label={t("scene.askFrom", { n: figNumber })}
        onClick={() => {
          askFrom(momentId);
        }}
      >
        <AskIcon />
        <span aria-hidden="true">{t("scene.ask")}</span>
      </button>
      <button
        type="button"
        className="stage__pin"
        aria-label={pinned ? t("scene.pinned") : t("scene.pinNamed", { n: figNumber })}
        title={pinned ? t("scene.pinned") : t("scene.pin")}
        aria-pressed={pinned}
        disabled={pinned}
        onClick={() => {
          pinMoment(momentId);
        }}
      >
        <PinIcon />
      </button>
    </span>
  );
}
