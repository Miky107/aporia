import type { ReactNode } from "react";

import { t } from "../../i18n/t";
import { formatControlValue } from "./SceneControls";
import { calloutNumberFor, primaryControl } from "./tourFocus";
import type { Tour, TourStep } from "./useTour";
import "./tour.css";

export interface TourCaptionProps {
  readonly tour: Tour;
  /** The figure's spec: the stage cards read the main control's value and the callout numbers from it. */
  readonly spec: unknown;
  /** Under reduced motion the walkthrough has no play button: it moves only one step at a time. */
  readonly reducedMotion: boolean;
}

/** O(1) A stage card's lead: its number, then the main control's value at that stage when the step sets it. */
function cardLead(step: TourStep, i: number, spec: unknown): string {
  const control = primaryControl(spec);
  const value = control ? step.set[control.param] : undefined;
  return value === undefined || !control
    ? String(i + 1)
    : `${String(i + 1)} · ${formatControlValue(value, control.step)}`;
}

function StageCards({ tour, spec }: { readonly tour: Tour; readonly spec: unknown }): ReactNode {
  const { steps, index, go } = tour;
  return (
    <ol className="fig-tour__stages">
      {steps.map((step, i) => (
        <li key={`${String(i)}-${step.title}`}>
          <button
            type="button"
            className="fig-tour__stage"
            aria-current={i === index ? "step" : undefined}
            onClick={() => {
              go(i);
            }}
          >
            <span className="fig-tour__lead">{cardLead(step, i, spec)}</span>
            {step.title === "" ? null : <span className="fig-tour__title">{step.title}</span>}
          </button>
        </li>
      ))}
    </ol>
  );
}

/** The navigation row: previous, the position, next, play (unless reduced motion or a single step) and the paused hint. */
function TourNav({
  tour,
  reducedMotion,
}: {
  readonly tour: Tour;
  readonly reducedMotion: boolean;
}): ReactNode {
  const { steps, index, playing, paused, go, toggle, resume } = tour;
  const last = steps.length - 1;
  return (
    <div className="fig-tour__nav">
      <button
        type="button"
        className="fig-control__step"
        disabled={index <= 0}
        aria-label={t("figure.tour.previous")}
        onClick={() => {
          go(index - 1);
        }}
      >
        <span aria-hidden="true">‹</span>
      </button>
      <span className="fig-control__of">
        {t("figure.control.position", { i: index + 1, n: last + 1 })}
      </span>
      <button
        type="button"
        className="fig-control__step"
        disabled={index >= last}
        aria-label={t("figure.tour.next")}
        onClick={() => {
          go(index + 1);
        }}
      >
        <span aria-hidden="true">›</span>
      </button>
      {reducedMotion || last === 0 ? null : (
        <button
          type="button"
          className="fig-control__play"
          aria-pressed={playing}
          aria-label={t(playing ? "figure.tour.pause" : "figure.tour.play")}
          onClick={toggle}
        >
          <span aria-hidden="true">{playing ? "❚❚" : "▶"}</span>
        </button>
      )}
      {paused && !reducedMotion ? (
        <>
          <span className="fig-tour__hint">{t("figure.tour.paused")}</span>
          <button type="button" className="fig-tour__resume" onClick={resume}>
            {t("figure.tour.resume")}
          </button>
        </>
      ) : null}
    </div>
  );
}

/** The walkthrough for the step on screen: stage cards, the sentence (with the number of the callout it is about), navigation and play. */
export function TourCaption({ tour, spec, reducedMotion }: TourCaptionProps): ReactNode {
  const { steps, index } = tour;
  const step = steps[index];
  if (!step) return null;
  const last = steps.length - 1;
  const n = calloutNumberFor(spec, step.focus);
  return (
    <div className="fig-tour" role="group" aria-label={t("figure.tour")}>
      {last > 0 ? <StageCards tour={tour} spec={spec} /> : null}
      <p className="fig-tour__say" aria-live="polite">
        {n === undefined ? null : (
          <span className="fig-tour__badge" aria-hidden="true">
            {n}
          </span>
        )}
        {step.say}
      </p>
      <TourNav tour={tour} reducedMotion={reducedMotion} />
    </div>
  );
}
