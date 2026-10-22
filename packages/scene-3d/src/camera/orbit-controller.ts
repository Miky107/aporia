import type { V3 } from "../expr/evaluate.js";
import { attachGestures } from "./gestures.js";
import { orbitFrom, rotateOrbit, zoomOrbit, type OrbitState } from "./orbit-state.js";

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
  readonly onChange: () => void;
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
  const initial = orbitFrom(options.position, options.target);
  let state = initial;
  let goal: V3 = initial.target;
  let velocity: Velocity = NO_VELOCITY;
  let held = false;

  const set = (next: OrbitState): void => {
    state = next;
    options.onChange();
  };
  const rotate = (dTheta: number, dPhi: number): void => {
    set(rotateOrbit(state, dTheta, dPhi));
  };
  const zoom = (factor: number): void => {
    set(zoomOrbit(state, factor));
  };
  const aim = (target: V3): void => {
    goal = target;
    if (!options.damping) set({ ...state, target });
  };
  const coast = (): boolean => {
    if (held || !options.damping) return false;
    velocity = { theta: velocity.theta * DAMPING, phi: velocity.phi * DAMPING };
    if (Math.abs(velocity.theta) + Math.abs(velocity.phi) < REST) return false;
    state = rotateOrbit(state, velocity.theta, velocity.phi);
    return true;
  };
  const easeAim = (): boolean => {
    if (gap(state.target, goal) < REST) return false;
    state = { ...state, target: towards(state.target, goal, AIM_EASE) };
    return true;
  };
  const step = (): boolean => {
    const turning = coast();
    const aiming = easeAim();
    return turning || aiming;
  };
  const reset = (): void => {
    velocity = NO_VELOCITY;
    goal = initial.target;
    set(initial);
  };

  const detach = bindGestures(el, options, {
    press: () => {
      held = true;
      velocity = NO_VELOCITY;
    },
    drag: (dx, dy) => {
      velocity = dragVelocity(dx, dy);
      rotate(velocity.theta, velocity.phi);
    },
    release: () => {
      held = false;
    },
    zoom,
  });

  return { state: () => state, step, rotate, zoom, aim, reset, dispose: detach };
}
