import {
  OrthographicCamera,
  PerspectiveCamera,
  Quaternion,
  Vector3,
  type Camera,
  type Box3,
} from "three";
import type { MotionFrame } from "@aporia/scene-runtime/motion";
import type { StageViewport } from "../schema.js";
import type { Point, Bounds } from "../types.js";
export type SpatialCamera = PerspectiveCamera | OrthographicCamera;
export interface SpatialPose {
  readonly position: readonly number[];
  readonly target: readonly number[];
  readonly quaternion?: readonly number[] | undefined;
  readonly distance?: number | undefined;
}
/** The same camera equations drive world labels and 2D/3D handover coordinates. */
export function createSpatialCamera(view: StageViewport, aspect: number): SpatialCamera {
  const camera =
    view.projection === "perspective"
      ? new PerspectiveCamera(view.camera?.fov ?? 45, aspect, 1e-6, 1e6)
      : new OrthographicCamera(-aspect, aspect, 1, -1, 1e-6, 1e6);
  setSpatialCamera(camera, view.camera ?? { position: [4, 3, 5], target: [0, 0, 0] }, aspect);
  return camera;
}
export function setSpatialCamera(camera: SpatialCamera, pose: SpatialPose, aspect: number): void {
  const p = vector(pose.position),
    target = vector(pose.target);
  if (p.distanceTo(target) < 1e-9) throw new Error("camera position must differ from its target");
  camera.position.copy(p);
  camera.lookAt(target);
  applyOrientation(camera, pose, target);
  const distance = pose.distance ?? camera.position.distanceTo(target);
  if (!(distance > 0 && Number.isFinite(distance)))
    throw new Error("camera distance must be positive");
  camera.near = Math.max(1e-8, distance / 1e4);
  camera.far = Math.max(1, distance * 1000);
  if (camera instanceof PerspectiveCamera) camera.aspect = aspect;
  else {
    const half = distance * Math.tan(Math.PI / 8);
    camera.left = -half * aspect;
    camera.right = half * aspect;
    camera.top = half;
    camera.bottom = -half;
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
}
export function cameraPose(
  frame: MotionFrame[string] | undefined,
  fallback: SpatialPose,
): SpatialPose {
  return {
    ...fallback,
    position: Array.isArray(frame?.["position"])
      ? (frame["position"] as number[])
      : fallback.position,
    target: Array.isArray(frame?.["target"]) ? (frame["target"] as number[]) : fallback.target,
    ...(Array.isArray(frame?.["quaternion"])
      ? { quaternion: frame["quaternion"] as number[] }
      : {}),
    ...(frame?.["distance"] === undefined ? {} : { distance: Number(frame["distance"]) }),
  };
}
export function projectPoint(
  point: readonly number[],
  camera: Camera,
  box: Bounds,
): Point | undefined {
  const world = vector(point),
    local = world.clone().applyMatrix4(camera.matrixWorldInverse);
  if (local.z >= 0) return undefined;
  const p = world.project(camera);
  if (p.z < -1 || p.z > 1) return undefined;
  return {
    x: box.x + ((p.x + 1) * box.width) / 2,
    y: box.y + ((1 - p.y) * box.height) / 2,
    z: p.z,
  };
}
export function fitSpatialCamera(
  bounds: Box3,
  camera: SpatialCamera,
  padding = 1.15,
): SpatialPose | undefined {
  if (bounds.isEmpty()) return undefined;
  const center = bounds.getCenter(new Vector3()),
    size = bounds.getSize(new Vector3());
  const aspect =
    camera instanceof PerspectiveCamera
      ? camera.aspect
      : (camera.right - camera.left) / (camera.top - camera.bottom);
  const fov = camera instanceof PerspectiveCamera ? camera.fov : 45;
  const radius = Math.max(1e-6, size.length() / 2),
    half = Math.atan(Math.tan((fov * Math.PI) / 360) * Math.min(1, aspect));
  const distance = (radius * padding) / Math.sin(half),
    direction = new Vector3(0, 0, 1).applyQuaternion(camera.quaternion);
  return {
    position: center.clone().addScaledVector(direction, distance).toArray(),
    target: center.toArray(),
  };
}
function vector(raw: readonly number[]): Vector3 {
  if (raw.length !== 3 || !raw.every(Number.isFinite)) throw new Error("invalid spatial vector");
  return new Vector3(raw[0], raw[1], raw[2]);
}

function applyOrientation(camera: SpatialCamera, pose: SpatialPose, target: Vector3): void {
  if (pose.quaternion) {
    if (pose.quaternion.length !== 4 || !pose.quaternion.every(Number.isFinite))
      throw new Error("invalid camera quaternion");
    const q = new Quaternion(...(pose.quaternion as [number, number, number, number]));
    if (q.length() < 1e-9) throw new Error("zero quaternion");
    camera.quaternion.copy(q.normalize());
  }
  if (pose.distance !== undefined)
    camera.position
      .copy(target)
      .add(new Vector3(0, 0, pose.distance).applyQuaternion(camera.quaternion));
}
