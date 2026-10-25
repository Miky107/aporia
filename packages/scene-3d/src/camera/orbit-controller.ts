import type { V3 } from "../expr/evaluate.js";
import { attachGestures } from "./gestures.js";
import {
  orbitFrom,
  orbitPosition,
  rotateOrbit,
  zoomOrbit,
  type OrbitState,
} from "./orbit-state.js";

/** Radians per pixel of drag; wheel zoom per pixel of wheel travel. */
export const ORBIT_SPEED = { drag: 0.008, wheel: 1.0015 } as const;
/** Fraction of the remaining rotation kept per frame after release. */
const DAMPING = 0.86;
/** Fraction of the remaining distance covered per frame by `aim`. */
const AIM_EASE = 0.15;
const REST = 1e-4;
const NO_VELOCITY = { theta: 0, phi: 0 };

export interface OrbitOptions {
  readonly position: V3;
  readonly target: V3;
  /** Inertia and aim easing; off for reduced motion, where every change is immediate. */
  readonly damping: boolean;
  /** Pointer and wheel orbit; off when the spec sets `camera.orbit` to false (keys are the mount's call). */
  readonly interactive: boolean;
  readonly now?: () => number;
  readonly onChange: () => void;
  /** Optional client-to-view drag mapping for transformed native panels. */
  readonly mapDrag?: (dx: number, dy: number) => readonly [number, number];
  /** A press that did not drag, at client coordinates; the mount picks the object under it. */
  readonly onTap: (x: number, y: number) => void;
}

export interface OrbitController {
  readonly state: () => OrbitState;
  /** Advances inertia and aim easing by one frame; true while still moving. */
  readonly step: () => boolean;
  readonly rotate: (dTheta: number, dPhi: number) => void;
  readonly zoom: (factor: number) => void;
  /** Moves the orbit centre toward `target`, keeping the radius and the angles. */
  readonly aim: (target: V3) => void;
  readonly move: (position: V3, target: V3, duration?: number) => void;
  readonly pause: () => void;
  readonly resume: () => void;
  readonly reset: () => void;
  readonly dispose: () => void;
}

type Velocity = { readonly theta: number; readonly phi: number };

const towards = (from: V3, to: V3, t: number): V3 => [
  from[0] + (to[0] - from[0]) * t,
  from[1] + (to[1] - from[1]) * t,
  from[2] + (to[2] - from[2]) * t,
];
const gap = (a: V3, b: V3): number => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

/** What the gestures do to the orbit; the controller owns the state they change. */
interface GestureActions {
  readonly press: () => void;
  readonly drag: (dx: number, dy: number) => void;
  readonly release: () => void;
  readonly zoom: (factor: number) => void;
}

/** Angular velocity of one drag step, in radians per frame. O(1). */
const dragVelocity = (dx: number, dy: number): Velocity => ({
  theta: -dx * ORBIT_SPEED.drag,
  phi: -dy * ORBIT_SPEED.drag,
});

/** Wires pointer, pinch and wheel to `actions` when the orbit is interactive; returns the detach. O(1). */
function bindGestures(el: HTMLElement, options: OrbitOptions, actions: GestureActions): () => void {
  if (!options.interactive) {
    const tap = (event: MouseEvent): void => {
      options.onTap(event.clientX, event.clientY);
    };
    el.addEventListener("click", tap);
    return () => {
      el.removeEventListener("click", tap);
    };
  }
  return attachGestures(el, {
    onPress: actions.press,
    onDrag: actions.drag,
    onPinch: actions.zoom,
    onWheel: (deltaY) => {
      actions.zoom(ORBIT_SPEED.wheel ** deltaY);
    },
    onTap: options.onTap,
    onRelease: actions.release,
  });
}

/** Drag, pinch and wheel orbit on an element, with inertia and aim easing. Pure camera math lives in orbit-state.ts. */
export function createOrbit(el: HTMLElement, options: OrbitOptions): OrbitController {
  return new Orbit(el, options);
}
class Orbit implements OrbitController {
  private current;
  private readonly initial;
  private goal;
  private velocity: Velocity = NO_VELOCITY;
  private held = false;
  private pausedAt: number | undefined;
  private readonly now: () => number;
  private readonly detach: () => void;
  private flight: { from: OrbitState; to: OrbitState; start: number; duration: number } | undefined;
  constructor(
    el: HTMLElement,
    private readonly options: OrbitOptions,
  ) {
    this.initial = orbitFrom(options.position, options.target);
    this.current = this.initial;
    this.goal = this.initial.target;
    this.now = options.now ?? (() => performance.now());
    this.detach = bindGestures(el, options, {
      press: () => {
        this.held = true;
        this.velocity = NO_VELOCITY;
        this.flight = undefined;
      },
      drag: (dx, dy) => {
        const [x, y] = options.mapDrag?.(dx, dy) ?? [dx, dy];
        this.velocity = dragVelocity(x, y);
        this.rotate(this.velocity.theta, this.velocity.phi);
      },
      release: () => {
        this.held = false;
      },
      zoom: (factor) => {
        this.zoom(factor);
      },
    });
  }
  state(): OrbitState {
    return this.current;
  }
  rotate(dTheta: number, dPhi: number): void {
    this.flight = undefined;
    this.set(rotateOrbit(this.current, dTheta, dPhi));
  }
  zoom(factor: number): void {
    this.flight = undefined;
    this.set(zoomOrbit(this.current, factor));
  }
  aim(target: V3): void {
    this.flight = undefined;
    this.goal = target;
    if (!this.options.damping) this.set({ ...this.current, target });
  }
  move(position: V3, target: V3, duration = 700): void {
    const next = orbitFrom(position, target);
    if (this.pausedAt !== undefined) this.pausedAt = this.now();
    this.velocity = NO_VELOCITY;
    this.goal = target;
    this.flight =
      this.options.damping && duration > 0
        ? { from: this.current, to: next, start: this.now(), duration }
        : undefined;
    if (!this.flight) this.current = next;
    this.options.onChange();
  }
  private set(next: OrbitState): void {
    this.current = next;
    this.options.onChange();
  }
  private coast(): boolean {
    if (this.held || !this.options.damping) return false;
    this.velocity = { theta: this.velocity.theta * DAMPING, phi: this.velocity.phi * DAMPING };
    if (Math.abs(this.velocity.theta) + Math.abs(this.velocity.phi) < REST) return false;
    this.current = rotateOrbit(this.current, this.velocity.theta, this.velocity.phi);
    return true;
  }
  private easeAim(): boolean {
    if (gap(this.current.target, this.goal) < REST) return false;
    this.current = { ...this.current, target: towards(this.current.target, this.goal, AIM_EASE) };
    return true;
  }
  step(): boolean {
    if (this.pausedAt !== undefined) return false;
    if (this.flight) {
      const t = Math.min(1, Math.max(0, (this.now() - this.flight.start) / this.flight.duration)),
        u = t * t * (3 - 2 * t);
      this.current = orbitFrom(
        towards(orbitPosition(this.flight.from), orbitPosition(this.flight.to), u),
        towards(this.flight.from.target, this.flight.to.target, u),
      );
      if (t === 1) this.flight = undefined;
      return this.flight !== undefined;
    }
    const turning = this.coast(),
      aiming = this.easeAim();
    return turning || aiming;
  }
  pause(): void {
    this.pausedAt ??= this.now();
  }
  resume(): void {
    if (this.pausedAt === undefined) return;
    if (this.flight) this.flight.start += this.now() - this.pausedAt;
    this.pausedAt = undefined;
  }
  reset(): void {
    this.flight = undefined;
    this.velocity = NO_VELOCITY;
    this.goal = this.initial.target;
    this.set(this.initial);
  }
  dispose(): void {
    this.flight = undefined;
    this.detach();
  }
}
