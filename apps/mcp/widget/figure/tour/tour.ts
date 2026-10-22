// Guided tour (docs/SCENES.md §3.3): the spec's steps through core `tourSteps`, and a pure stepper with calm autoplay.
// Locked until the figure reveals.
import { tourSteps, type SceneSpec, type TourStepDecl } from "@aporia/core";

import { isRecord, recordAt } from "../../shared/read.js";

export type TourStep = TourStepDecl;

type RawStep = NonNullable<SceneSpec["tour"]>["steps"][number];

const isStep = (raw: unknown): raw is RawStep =>
  isRecord(raw) && typeof raw["id"] === "string" && typeof raw["caption"] === "string";

/**
 * The spec's tour steps with defaults filled by core; empty without a tour. The server validated the spec, so the only
 * check here is the shape `tourSteps` reads (records with `id` and `caption`). O(steps).
 */
export function tourOf(spec: unknown): TourStep[] {
  const raw: unknown = recordAt(spec, "tour")["steps"];
  if (!Array.isArray(raw)) return [];
  const steps = raw.filter(isStep);
  return steps.length === raw.length ? tourSteps({ steps }) : [];
}

/** The numeric values a step sets: the only kind a param takes in the runtime. O(set). */
export const numericSet = (step: TourStep): Record<string, number> =>
  Object.fromEntries(
    Object.entries(step.set).filter((e): e is [string, number] => typeof e[1] === "number"),
  );

export interface TourState {
  readonly index: number;
  readonly playing: boolean;
}

export const TOUR_START: TourState = { index: 0, playing: false };

/** Calm pace: one step every few seconds, never faster. */
export const AUTOPLAY_MS = 3200;

export type TourAction = "next" | "prev" | "play" | "pause" | "tick" | { readonly go: number };

const clamp = (i: number, count: number): number => Math.max(0, Math.min(count - 1, i));

/** Next tour state. Autoplay stops at the last step; with reduced motion it never starts. */
export function stepTour(
  s: TourState,
  action: TourAction,
  count: number,
  reducedMotion: boolean,
): TourState {
  if (typeof action === "object") return { index: clamp(action.go, count), playing: false };
  const last = count - 1;
  const table: Readonly<Record<Exclude<TourAction, object>, () => TourState>> = {
    next: () => ({ index: clamp(s.index + 1, count), playing: false }),
    prev: () => ({ index: clamp(s.index - 1, count), playing: false }),
    play: () => ({ index: s.index >= last ? 0 : s.index, playing: !reducedMotion && count > 1 }),
    pause: () => ({ ...s, playing: false }),
    tick: () => (s.playing ? { index: clamp(s.index + 1, count), playing: s.index + 1 < last } : s),
  };
  return table[action]();
}

/** Short card label "2 · 30°": the step title, else its single set value, else just the step number. O(set). */
export function cardLabel(step: TourStep, index: number): string {
  const values = Object.values(step.set);
  const name = step.title !== "" ? step.title : values.length === 1 ? String(values[0]) : "";
  return name === "" ? String(index + 1) : `${String(index + 1)} · ${name}`;
}
