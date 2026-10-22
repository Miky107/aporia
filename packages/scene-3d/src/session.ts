import { frameBounds, worldBounds, type CameraCue } from "./camera/framing.js";
import { Vector3, type PerspectiveCamera, type Scene } from "three";
import { describeScene, nameOf } from "./a11y/describe.js";
import type { Translator } from "./a11y/i18n.js";
import type { Space3dOptions } from "./api.js";
import type { OrbitController } from "./camera/orbit-controller.js";
import { orbitPosition, type OrbitState } from "./camera/orbit-state.js";
import type { V3 } from "./expr/evaluate.js";
import { emphasisFor, setEmphasis } from "./interaction/highlight.js";
import { isShown, toNdc } from "./interaction/pick.js";
import { keyIntent, type KeyIntent } from "./interaction/keys.js";
import {
  EMPTY_SELECTION,
  reduceSelection,
  tabStep,
  type SelectionAction,
  type SelectionState,
} from "./interaction/selection.js";
import type { Loop } from "./render/loop.js";
import type { SceneGraph } from "./render/graph.js";
import type { PickPort, RenderPort } from "./render/ports.js";

/** Everything one mounted scene holds while it is alive. The selection and the highlight change over time. */
export interface Session {
  visible?: boolean;
  framing?: CameraCue | undefined;
  readonly stopDrags?: () => void;
  readonly host: HTMLElement;
  readonly onKey: (event: KeyboardEvent) => void;
  readonly graph: SceneGraph;
  readonly options: Space3dOptions;
  readonly tr: Translator;
  readonly accent: string;
  readonly canvas: HTMLCanvasElement;
  readonly live: HTMLElement;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  /** False when the spec turns orbit off: pointer and camera keys then do nothing. */
  readonly interactive: boolean;
  readonly renderer: RenderPort;
  readonly picker: PickPort;
  readonly orbit: OrbitController;
  readonly loop: Loop;
  selection: SelectionState;
  highlight: ReadonlySet<string>;
}

/** O(1) The name a reader hears for an object id; the id itself when no object has it. */
function nodeName(s: Session, id: string): string {
  const entry = s.graph.byId.get(id);
  return entry === undefined ? id : nameOf(entry.node);
}

/** O(1) The announcement for keyboard focus landing on `id`; nothing when focus is cleared. */
const announceFocus = (s: Session, id: string | undefined): string | undefined =>
  id === undefined ? undefined : s.tr.t("focus.announce", { name: nodeName(s, id) });

/** O(1) The announcement for a new selection. */
const announceSelect = (s: Session, id: string): string =>
  s.tr.t("select.announce", { name: nodeName(s, id) });

/** O(entries) Ids a reader can reach by keyboard or pointer, in tree order: pickable and shown, each id once. */
export function pickableIds(s: Session): string[] {
  const ids = s.graph.entries
    .filter((e) => e.node.pick && isShown(e.wrapper))
    .map((e) => e.node.id);
  return [...new Set(ids)];
}

/** O(entries) Paints every object's emphasis from the current selection and highlight. */
export function applyEmphasis(s: Session): void {
  s.graph.entries.forEach((e) => {
    setEmphasis(e.content, emphasisFor(e.node.id, s.selection, s.highlight), s.accent);
  });
}

/**
 * O(entries) Stores the next selection, tells the host when the selected object changed, repaints, and says
 * `message` aloud when there is one.
 */
function commit(s: Session, next: SelectionState, message?: string): void {
  const changed = next.selected !== s.selection.selected;
  s.selection = next;
  const label = s.host.querySelector("[data-space-selection]");
  const selected = next.selected ?? next.focused;
  if (label)
    label.textContent =
      selected === undefined
        ? ""
        : s.tr.t(next.selected === undefined ? "describe.focus" : "describe.selected", {
            name: nodeName(s, selected),
          });
  if (changed) s.options.onSelect?.(next.selected ?? null);
  applyEmphasis(s);
  if (message !== undefined) s.live.textContent = message;
  s.loop.request();
}

/** O(n) Moves keyboard focus one object forward or back, wrapping, and announces the object it lands on. */
function moveFocus(s: Session, action: SelectionAction): void {
  const next = reduceSelection(s.selection, action, pickableIds(s));
  commit(s, next, announceFocus(s, next.focused));
}

/** O(n) Selects the focused object, or keeps the selection when nothing is focused. */
function selectFocused(s: Session): void {
  const next = reduceSelection(s.selection, "select", pickableIds(s));
  const id = next.selected;
  commit(
    s,
    next,
    id === undefined || id === s.selection.selected ? undefined : announceSelect(s, id),
  );
}

/**
 * O(n) Tab steps keyboard focus through the objects. Past either end the key is released and focus is cleared, so
 * the browser moves on to the next control. Returns whether the key was used.
 */
function tabKey(s: Session, step: 1 | -1): boolean {
  const next = tabStep(pickableIds(s), s.selection.focused, step);
  commit(s, { ...s.selection, focused: next }, announceFocus(s, next));
  return next !== undefined;
}

/** O(1) Orbit, zoom and reset; ignored when the spec turns orbit off. Returns whether the key was used. */
function cameraKey(s: Session, intent: KeyIntent): boolean {
  if (!s.interactive) return false;
  switch (intent.kind) {
    case "orbit":
      s.orbit.rotate(intent.dTheta, intent.dPhi);
      return true;
    case "zoom":
      s.orbit.zoom(intent.factor);
      return true;
    case "reset":
      s.framing = undefined;
      s.orbit.reset();
      return true;
    default:
      return false;
  }
}

/** O(n) Runs one key intent against the scene. Returns whether the scene used the key. */
function runKey(s: Session, intent: KeyIntent): boolean {
  switch (intent.kind) {
    case "tab":
      return tabKey(s, intent.step);
    case "focus":
      moveFocus(s, intent.step === 1 ? "next" : "previous");
      return true;
    case "select":
      selectFocused(s);
      return true;
    case "clear":
      commit(s, EMPTY_SELECTION, s.tr.t("clear.announce"));
      return true;
    default:
      return cameraKey(s, intent);
  }
}

/** O(n) Handles a key press on the host; a key the scene uses is prevented from scrolling the page. */
export function keyDown(s: Session, event: KeyboardEvent): void {
  const intent = keyIntent(event.key, event.shiftKey);
  if (intent !== undefined && runKey(s, intent)) event.preventDefault();
}

/** O(entries) A pointer tap selects the object under it, or clears the selection over empty space. */
export function tapAt(s: Session, clientX: number, clientY: number): void {
  const ndc = toNdc(clientX, clientY, s.canvas.getBoundingClientRect());
  const id = s.picker.pick(ndc, s.camera, s.graph.root);
  if (id === undefined) {
    commit(s, EMPTY_SELECTION, s.tr.t("clear.announce"));
    return;
  }
  commit(s, { focused: id, selected: id }, announceSelect(s, id));
}

/** O(entries) Mean world position of the highlighted objects, or undefined when none is highlighted. */
function centreOf(s: Session): V3 | undefined {
  s.graph.root.updateMatrixWorld(true);
  const points = s.graph.entries
    .filter((e) => s.highlight.has(e.node.id))
    .map((e) => e.wrapper.getWorldPosition(new Vector3()));
  if (points.length === 0) return undefined;
  const mean = points.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(points.length);
  return [mean.x, mean.y, mean.z];
}

/** O(entries) Highlights the given object ids and eases the camera toward them; an empty list clears the highlight. */
export function setHighlight(s: Session, ids: readonly string[]): void {
  s.highlight = new Set(ids);
  const centre = centreOf(s);
  if (centre !== undefined) s.orbit.aim(centre);
  applyEmphasis(s);
  s.loop.request();
}

/** Highlights without changing the viewpoint. Reader selection is not a camera command. */
export function highlightOnly(s: Session, ids: readonly string[]): void {
  s.highlight = new Set(ids);
  applyEmphasis(s);
  s.loop.request();
}

export function frameObjects(s: Session, cue: CameraCue, animate = true): void {
  const pose = fittedPose(s, cue);
  if (!pose) return;
  s.framing = cue.position === undefined ? cue : undefined;
  const distance = Math.hypot(...pose.position.map((v, i) => v - (pose.target[i] as number)));
  s.camera.near = Math.max(1e-7, distance / 1000);
  s.camera.far = Math.max(1000, distance * 100);
  s.camera.updateProjectionMatrix();
  s.orbit.move(pose.position, pose.target, animate ? (cue.duration ?? 700) : 0);
  s.loop.request();
}
function fittedPose(s: Session, cue: CameraCue) {
  const objects = cue.objects;
  const roots =
    objects === undefined
      ? [s.graph.root]
      : s.graph.entries.filter((e) => objects.includes(e.node.id)).map((e) => e.wrapper);
  const fit = frameBounds(worldBounds(roots), s.orbit.state(), {
    fov: s.camera.fov,
    aspect: s.camera.aspect,
    padding: cue.padding,
  });
  const position = cue.position ?? fit?.position,
    target = cue.target ?? fit?.target;
  return validVector(position) && validVector(target) ? { position, target } : undefined;
}
function validVector(v: readonly number[] | undefined): v is V3 {
  return v !== undefined && v.length === 3 && v.every(Number.isFinite);
}

/** O(1) Resizes the drawing buffer and the camera's aspect. A size with no area (a hidden host) is ignored. */
export function resizeView(s: Session, width: number, height: number): void {
  if (!(width > 0 && height > 0)) return;
  s.renderer.setSize(width, height);
  s.camera.aspect = width / height;
  s.camera.updateProjectionMatrix();
  if (s.framing) frameObjects(s, s.framing, false);
  s.loop.request();
}

/** O(1) Puts the camera on the orbit, looking at its target. */
function placeCamera(camera: PerspectiveCamera, state: OrbitState): void {
  const [x, y, z] = orbitPosition(state);
  const [tx, ty, tz] = state.target;
  camera.position.set(x, y, z);
  camera.lookAt(tx, ty, tz);
  camera.updateMatrixWorld();
}

/**
 * O(scene) One frame: applies inertia and aim easing, places the camera and draws. Returns true while the camera
 * is still moving, which keeps the loop scheduling frames.
 */
export function frame(s: Session): boolean {
  if (s.visible === false) return false;
  const moving = s.orbit.step();
  placeCamera(s.camera, s.orbit.state());
  s.renderer.draw(s.scene, s.camera);
  s.options.onView?.({ position: orbitPosition(s.orbit.state()), target: s.orbit.state().target });
  return moving;
}

/** O(entries) After a scene update: repaints emphasis, since rebuilt materials start from their base look. */
export function refresh(s: Session): void {
  applyEmphasis(s);
  s.loop.request();
}

/** O(entries) What is visible now, in the mount locale. */
export function describeSession(s: Session): string {
  return describeScene(
    s.graph.entries.map((e) => e.node),
    s.selection,
    s.tr,
  );
}
