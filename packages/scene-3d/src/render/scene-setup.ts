import type { Space3dProps } from "@aporia/core/generated";
import {
  AmbientLight,
  AxesHelper,
  Box3,
  DirectionalLight,
  GridHelper,
  PerspectiveCamera,
  Scene,
  Vector3,
  type Object3D,
} from "three";
import type { Scope } from "../api.js";
import { fitView } from "../camera/orbit-state.js";
import { evalNum, evalVec3, type EvalCtx, type V3 } from "../expr/evaluate.js";
import { flatColor, type Space3dTheme } from "../materials/resolve.js";

const DEFAULT_FOV = 45;
/** Half-extent in world units of the view when the scene has no geometry to frame. */
const EMPTY_RADIUS = 2;
const MIN_RADIUS = 1;
const NEAR = 0.05;
const FAR = 1000;
const ORIGIN: V3 = [0, 0, 0];
const THEME_FIELDS = ["accent", "tension", "ink", "muted", "surface"] as const;

export interface SceneCamera {
  readonly camera: PerspectiveCamera;
  /** Where the orbit starts (and where `reset` returns): the spec's view, or one framing the scene. */
  readonly start: { readonly position: V3; readonly target: V3 };
  /** False when the spec sets `camera.orbit` to false; pointer and wheel then do nothing. */
  readonly interactive: boolean;
}

/** O(objects) Bounds of everything under `root`, or undefined when nothing is drawn. */
function boundsOf(root: Object3D): Box3 | undefined {
  root.updateMatrixWorld(true);
  const box = new Box3().setFromObject(root);
  return box.isEmpty() ? undefined : box;
}

/** O(objects) A view that frames the scene's bounds at `fovDeg`, or the origin when nothing is drawn. */
function framedView(root: Object3D, fovDeg: number): { position: V3; target: V3 } {
  const box = boundsOf(root);
  if (box === undefined) return fitView(ORIGIN, EMPTY_RADIUS, fovDeg);
  const centre = box.getCenter(new Vector3());
  const radius = Math.max(box.getSize(new Vector3()).length() / 2, MIN_RADIUS);
  return fitView([centre.x, centre.y, centre.z], radius, fovDeg);
}

/**
 * O(objects) The perspective camera and its start view. Spec values win over the framed view, and each
 * expression is evaluated under `scope`. Complexity note: one bounds pass, then constant work.
 */
export function createCamera(
  props: Space3dProps,
  root: Object3D,
  scope: Scope,
  aspect: number,
): SceneCamera {
  const ctx: EvalCtx = { scope };
  const spec = props.camera;
  const fov = evalNum(spec?.fov, DEFAULT_FOV, ctx, "camera.fov");
  const framed = framedView(root, fov);
  const position = evalVec3(spec?.position, framed.position, ctx, "camera.position");
  const target = evalVec3(spec?.target, framed.target, ctx, "camera.target");
  const camera = new PerspectiveCamera(fov, aspect, NEAR, FAR);
  camera.position.set(position[0], position[1], position[2]);
  camera.lookAt(target[0], target[1], target[2]);
  return { camera, start: { position, target }, interactive: spec?.orbit !== false };
}

/** O(1) Lights, the optional grid and axes, and `root`. The background stays transparent so the host shows through. */
export function createScene(props: Space3dProps, root: Object3D, theme: Space3dTheme): Scene {
  const scene = new Scene();
  const key = new DirectionalLight(0xffffff, 1.4);
  key.position.set(3, 5, 4);
  scene.add(new AmbientLight(0xffffff, 0.7), key);
  if (props.grid === true)
    scene.add(new GridHelper(10, 10, flatColor("ink", theme), flatColor("muted", theme)));
  if (props.axes === true) scene.add(new AxesHelper(1.5));
  scene.add(root);
  return scene;
}

const prefersDark = (): boolean =>
  typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;

/**
 * O(1) Theme from the host's computed `--scene-*` tokens and the colour scheme. Tokens that are not set stay
 * absent, so the material defaults apply.
 */
export function readTheme(host: HTMLElement): Space3dTheme {
  const style = getComputedStyle(host);
  const theme: {
    dark: boolean;
    accent?: string;
    tension?: string;
    ink?: string;
    muted?: string;
    surface?: string;
  } = {
    dark: prefersDark(),
  };
  THEME_FIELDS.forEach((field) => {
    const value = style.getPropertyValue(`--scene-${field}`).trim();
    if (value !== "") theme[field] = value;
  });
  return theme;
}
