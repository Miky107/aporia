// Tour playback for the figure shell: the open figure's steps, the step the person is on, and the calm autoplay timer.
import type { Timers } from "../../shared/debounce.js";
import {
  AUTOPLAY_MS,
  numericSet,
  stepTour,
  TOUR_START,
  tourOf,
  type TourAction,
  type TourState,
  type TourStep,
} from "./tour.js";

/** A view of the tour: the inline bar and the fullscreen one. */
export interface TourView {
  /** `state` is undefined while the person is not on a step (before using the tour, or once they move off it). */
  render(steps: readonly TourStep[], state: TourState | undefined, locked: boolean): void;
}

/** O(set) Whether the scope holds every value `step` sets; a param the scope lacks is ignored. */
export function holds(step: TourStep, params: Readonly<Record<string, number>>): boolean {
  return Object.entries(numericSet(step)).every(([k, v]) => {
    const now = params[k];
    return now === undefined || Math.abs(now - v) <= 1e-9 * Math.max(1, Math.abs(v));
  });
}

export class TourPlayer {
  private steps: TourStep[] = [];
  private state: TourState = TOUR_START;
  private touring = false;
  private timer: unknown;
  /** Where and how the tour was last shown, so leaving it can update the views. */
  private shown: { readonly views: readonly TourView[]; readonly locked: boolean } = {
    views: [],
    locked: false,
  };

  /** `onTick` runs when autoplay advances; the owner then acts with "tick". */
  constructor(
    private readonly timers: Timers,
    private readonly reducedMotion: boolean,
    private readonly onTick: () => void,
  ) {}

  /** Loads the tour of `spec` from its first step. O(steps). */
  load(spec: unknown): void {
    this.reset();
    this.steps = tourOf(spec);
  }

  /** No tour, no timer. O(1). */
  reset(): void {
    this.timers.clear(this.timer);
    this.timer = undefined;
    this.steps = [];
    this.state = TOUR_START;
    this.touring = false;
  }

  /** The step the person is on, once they have used the tour. O(1). */
  current(): TourStep | undefined {
    return this.touring ? this.steps[this.state.index] : undefined;
  }

  /** Applies `action` and returns the step to show; undefined without a tour. O(1). */
  act(action: TourAction): TourStep | undefined {
    if (this.steps.length === 0) return undefined;
    this.touring = true;
    this.state = stepTour(this.state, action, this.steps.length, this.reducedMotion);
    this.timers.clear(this.timer);
    this.timer = this.state.playing ? this.timers.set(this.onTick, AUTOPLAY_MS) : undefined;
    return this.steps[this.state.index];
  }

  /**
   * Leaves the tour once the scope no longer holds the current step's values (the person moved a control): autoplay
   * stops and the views last rendered show no current step. True when it left. O(set + views × steps).
   */
  follow(params: Readonly<Record<string, number>>): boolean {
    const step = this.current();
    if (!step || holds(step, params)) return false;
    this.timers.clear(this.timer);
    this.timer = undefined;
    this.state = { index: this.state.index, playing: false };
    this.touring = false;
    this.render(this.shown.views, this.shown.locked);
    return true;
  }

  /** Shows the tour in `views`, with a current step only while the person is on it. O(views × steps). */
  render(views: readonly TourView[], locked: boolean): void {
    this.shown = { views, locked };
    for (const v of views) v.render(this.steps, this.touring ? this.state : undefined, locked);
  }
}
