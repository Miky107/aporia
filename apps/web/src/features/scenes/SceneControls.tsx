import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

import { t } from "../../i18n/t";
import { figureControls } from "../moments/scene/runtime-adapter";
import type { SceneControl } from "../moments/scene/runtime-adapter";

/** Time a stage stays on screen while playing: long enough to read what changed. */
export const PLAY_MS = 1400;
const MAX_DECIMALS = 3;

/** A control's new value. `playback` marks a stop the stepper plays on its own: it moves the figure, not the evidence. */
type OnChange = (param: string, value: number, playback?: boolean) => void;

/** O(1) Decimals the control's step shows: 0.1 -> 1, 0.25 -> 2, 1 -> 0. */
function decimalsOf(step: number): number {
  if (!Number.isFinite(step) || step <= 0 || Number.isInteger(step)) return 0;
  const digits = String(step).split(".")[1]?.length ?? MAX_DECIMALS;
  return Math.min(digits, MAX_DECIMALS);
}

/** The value as the control's step reads it, never a float artefact like 0.30000000000000004. */
export const formatControlValue = (value: number, step: number): string =>
  Number(value.toFixed(decimalsOf(step))).toLocaleString(undefined, {
    maximumFractionDigits: decimalsOf(step),
  });

interface ControlProps {
  readonly control: SceneControl;
  readonly value: number;
  readonly onChange: OnChange;
}

function Slider({ control, value, onChange }: ControlProps): ReactNode {
  const id = useId();
  return (
    <div className="fig-control">
      <label className="fig-control__label" htmlFor={id}>
        {control.label}
      </label>
      <input
        id={id}
        className="fig-control__range"
        type="range"
        min={control.min}
        max={control.max}
        step={control.step}
        value={value}
        onChange={(event) => {
          onChange(control.param, event.currentTarget.valueAsNumber);
        }}
      />
      <output className="fig-control__value" htmlFor={id}>
        {formatControlValue(value, control.step)}
      </output>
    </div>
  );
}

function Toggle({ control, value, onChange }: ControlProps): ReactNode {
  const id = useId();
  const on = value >= 0.5;
  return (
    <div className="fig-control">
      <input
        id={id}
        className="fig-control__switch"
        type="checkbox"
        role="switch"
        checked={on}
        onChange={() => {
          onChange(control.param, on ? 0 : 1);
        }}
      />
      <label className="fig-control__label" htmlFor={id}>
        {control.label}
      </label>
    </div>
  );
}

interface Playback {
  readonly playing: boolean;
  /** Plays from the first stop when the run is at its end, otherwise pauses or resumes. */
  readonly toggle: () => void;
  /** Stops for a manual step, which sends its own change. */
  readonly halt: () => void;
}

/**
 * Plays a stepper forward one stop at a time and stops at the last one. The stops playback reaches only move the figure;
 * when it stops, the stop it ends on is sent once as the learner's change, so a played run is one evidence event.
 */
function usePlayback(control: SceneControl, at: number, onChange: OnChange): Playback {
  const [playing, setPlaying] = useState(false);
  /** Playback has moved the figure since its evidence was last sent. */
  const moved = useRef(false);
  const last = control.values.length - 1;
  useEffect(() => {
    if (!playing) return;
    if (at >= last) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      moved.current = true;
      onChange(control.param, control.values[at + 1] ?? control.max, true);
    }, PLAY_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [playing, at, last, control, onChange]);
  useEffect(() => {
    if (playing || !moved.current) return;
    moved.current = false;
    onChange(control.param, control.values[at] ?? control.min);
  }, [playing, at, control, onChange]);
  return {
    playing,
    toggle: () => {
      if (!playing && at >= last) {
        moved.current = true;
        onChange(control.param, control.values[0] ?? control.min, true);
      }
      setPlaying(!playing);
    },
    halt: () => {
      moved.current = false;
      setPlaying(false);
    },
  };
}

/** O(stops) Index of the stop nearest the value. */
const nearestStop = (values: readonly number[], value: number): number =>
  values.reduce(
    (best, v, i) => (Math.abs(v - value) < Math.abs((values[best] ?? v) - value) ? i : best),
    0,
  );

/** O(stops) Stops that only count stages (0, 1, 2, ... or 1, 2, 3, ...): the position says it all, the raw value repeats it. */
const countsStages = (values: readonly number[]): boolean =>
  (values[0] === 0 || values[0] === 1) && values.every((v, i) => v === (values[0] ?? 0) + i);

function Stepper({ control, value, onChange }: ControlProps): ReactNode {
  const at = nearestStop(control.values, value);
  const last = control.values.length - 1;
  const { playing, toggle, halt } = usePlayback(control, at, onChange);
  const go = (i: number): void => {
    halt();
    onChange(control.param, control.values[i] ?? value);
  };
  const label = control.label;
  return (
    <div className="fig-control fig-control--stepper" role="group" aria-label={label}>
      <span className="fig-control__label">{label}</span>
      <button
        type="button"
        className="fig-control__step"
        disabled={at <= 0}
        aria-label={t("figure.control.previous", { label })}
        onClick={() => {
          go(at - 1);
        }}
      >
        <span aria-hidden="true">‹</span>
      </button>
      <output className="fig-control__value" aria-live="polite">
        {countsStages(control.values)
          ? null
          : formatControlValue(control.values[at] ?? value, control.step)}
        <span className="fig-control__of">
          {t("figure.control.position", { i: at + 1, n: last + 1 })}
        </span>
      </output>
      <button
        type="button"
        className="fig-control__step"
        disabled={at >= last}
        aria-label={t("figure.control.next", { label })}
        onClick={() => {
          go(at + 1);
        }}
      >
        <span aria-hidden="true">›</span>
      </button>
      {control.playable ? (
        <button
          type="button"
          className="fig-control__play"
          aria-pressed={playing}
          aria-label={t(playing ? "figure.control.pause" : "figure.control.play", { label })}
          onClick={toggle}
        >
          <span aria-hidden="true">{playing ? "❚❚" : "▶"}</span>
        </button>
      ) : null}
    </div>
  );
}

const CONTROL_VIEWS: Readonly<Record<SceneControl["kind"], (props: ControlProps) => ReactNode>> = {
  slider: Slider,
  stepper: Stepper,
  toggle: Toggle,
};

/** A control the composer did not name (or named by its param id) gets a generic name in the learner's language. */
const named = (control: SceneControl): SceneControl =>
  control.label.trim() === "" || control.label === control.param
    ? {
        ...control,
        label: t(control.kind === "stepper" ? "figure.control.step" : "figure.control.value"),
      }
    : control;

export interface SceneControlsProps {
  readonly spec: unknown;
  /** Values the learner set; a control the learner has not moved shows its initial value. */
  readonly params: Readonly<Record<string, number>>;
  readonly onChange: OnChange;
}

/**
 * The figure's controls under it: a slider for a continuous quantity, a stepper (with play when it runs through stages
 * or time) for a discrete one, a switch for a toggle. Only controls that set a param the figure reads are drawn.
 */
export function SceneControls({ spec, params, onChange }: SceneControlsProps): ReactNode {
  const controls = useMemo(() => figureControls(spec), [spec]);
  if (controls.length === 0) return null;
  return (
    <div className="fig-controls" role="group" aria-label={t("figure.controls")}>
      {controls.map((control) => {
        const View = CONTROL_VIEWS[control.kind];
        return (
          <View
            key={control.id}
            control={named(control)}
            value={params[control.param] ?? control.init}
            onChange={onChange}
          />
        );
      })}
    </div>
  );
}
