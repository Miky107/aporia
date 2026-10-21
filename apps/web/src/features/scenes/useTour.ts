import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/** Time a walkthrough step stays on screen while playing: long enough to read its sentence and see what it set. */
export const TOUR_MS = 3200;

/** A walkthrough step as the figure can apply it: the sentence, the primitive it looks at, and numeric param values. */
export interface TourStep {
  readonly say: string;
  /** Short stage name for its card; empty when the composer gave none. */
  readonly title: string;
  readonly focus: string;
  readonly set: Readonly<Record<string, number>>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** O(keys) A step's `set` as numbers: booleans become 1/0, numeric strings their number, anything else is dropped. */
function numericSet(set: unknown): Record<string, number> {
  if (!isRecord(set)) return {};
  const out: Record<string, number> = {};
  for (const [param, raw] of Object.entries(set)) {
    const value =
      typeof raw === "boolean"
        ? Number(raw)
        : typeof raw === "string" && raw.trim() !== ""
          ? Number(raw)
          : raw;
    if (typeof value === "number" && Number.isFinite(value)) out[param] = value;
  }
  return out;
}

/** O(steps) The spec's tour as applicable steps; a step without a sentence is skipped. Never throws. */
export function tourSteps(spec: unknown): TourStep[] {
  const tour = isRecord(spec) ? spec["tour"] : undefined;
  if (!Array.isArray(tour)) return [];
  return tour.flatMap((step): TourStep[] => {
    if (!isRecord(step) || typeof step["say"] !== "string" || step["say"].trim() === "") return [];
    const text = (key: string): string => (typeof step[key] === "string" ? step[key] : "");
    return [
      {
        say: step["say"],
        title: text("title"),
        focus: text("focus"),
        set: numericSet(step["set"]),
      },
    ];
  });
}

type OnChange = (param: string, value: number, playback?: boolean) => void;

export interface Tour {
  readonly steps: readonly TourStep[];
  readonly index: number;
  readonly playing: boolean;
  /** The learner interrupted auto-play before its end: the figure offers to resume. */
  readonly paused: boolean;
  /** Shows a step and applies what it sets, pausing auto-play. */
  readonly go: (index: number) => void;
  /** Plays from the first step when the walkthrough is at its end, otherwise pauses or resumes. */
  readonly toggle: () => void;
  /** The learner touched the figure: auto-play stops and leaves the figure where it is. */
  readonly stop: () => void;
  /** Continues auto-play from the step on screen after an interruption. */
  readonly resume: () => void;
}

/**
 * The composer's walkthrough of a figure. It applies each step's `set` as playback (it moves the figure, never the
 * evidence) and plays on its own until the learner touches the figure or it reaches the last step; under reduced
 * motion it never plays on its own and each step is shown only when asked for.
 */
export function useTour(spec: unknown, onChange: OnChange, reducedMotion: boolean): Tour {
  const steps = useMemo(() => tourSteps(spec), [spec]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const applied = useRef(-1);
  const last = steps.length - 1;

  useEffect(() => {
    applied.current = -1;
    setIndex(0);
    setPaused(false);
    setPlaying(!reducedMotion && steps.length > 1);
  }, [steps, reducedMotion]);

  useEffect(() => {
    const step = steps[index];
    if (!step || applied.current === index) return;
    applied.current = index;
    for (const [param, value] of Object.entries(step.set)) onChange(param, value, true);
  }, [steps, index, onChange]);

  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setIndex(index + 1);
    }, TOUR_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [playing, index, last]);

  const go = useCallback(
    (next: number) => {
      setPlaying(false);
      setIndex(Math.min(Math.max(next, 0), Math.max(last, 0)));
    },
    [last],
  );
  const toggle = useCallback(() => {
    if (reducedMotion) return;
    if (!playing && index >= last) setIndex(0);
    setPlaying(!playing);
  }, [reducedMotion, playing, index, last]);
  const stop = useCallback(() => {
    setPlaying((was) => {
      if (was) setPaused(true);
      return false;
    });
  }, []);
  const resume = useCallback(() => {
    if (reducedMotion) return;
    setPaused(false);
    if (index >= last) setIndex(0);
    setPlaying(true);
  }, [reducedMotion, index, last]);
  return { steps, index, playing, paused: paused && !playing, go, toggle, stop, resume };
}

/** Stops the tour when the learner presses a pointer or a key anywhere inside the element (the figure and its controls). */
export function useStopOnInput(
  element: { readonly current: HTMLElement | null },
  stop: () => void,
  active: boolean,
): void {
  useEffect(() => {
    const node = element.current;
    if (!node || !active) return;
    node.addEventListener("pointerdown", stop, true);
    node.addEventListener("keydown", stop, true);
    return () => {
      node.removeEventListener("pointerdown", stop, true);
      node.removeEventListener("keydown", stop, true);
    };
  }, [element, stop, active]);
}
