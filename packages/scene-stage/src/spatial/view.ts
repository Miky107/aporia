import { orbitOrientation, readerOrbitPose, orbitDrag } from "./orbit-pose.js";
import { SpatialPanel } from "./panel.js";
import { resolveStage } from "../resolve/index.js";
import { visualAlpha } from "../render/alpha.js";
import { updatePieceKeys } from "./piece-controls.js";
import { bindSpatialManipulation } from "./manipulate.js";
import { resolvePoses } from "../resolve/poses.js";
import type { NodePose } from "../resolve/properties.js";
import { Vector3, type Quaternion, type Object3D } from "three";
import {
  updateGraph,
  rethemeGraph,
  disposeGraph,
  createOrbit,
  orbitPosition,
  worldBounds,
  pickAt,
  setEmphasis,
} from "@aporia/scene-3d/kernel";
import type { MotionFrame } from "@aporia/scene-runtime/motion";
import type { Bounds, Point, StageContext, Matrix2 } from "../types.js";
import { stageViewports } from "../geometry/viewports.js";
import { setSpatialCamera, cameraPose, projectPoint, fitSpatialCamera } from "./camera.js";
import { applySpatialPose } from "./pose.js";
import type { SpatialCallbacks } from "./types.js";
import { buildSpatialParts, type SpatialInput } from "./parts.js";
export class SpatialView {
  private readonly parts;
  private readonly orbit;
  private readonly stop;
  private ticket: number | undefined;
  private visible = true;
  private userCamera = false;
  private gestureOrientation: Quaternion | undefined;
  private applying = false;
  private disposed = false;
  private box: Bounds = { x: 0, y: 0, width: 1, height: 1 };
  private pose: MotionFrame[string] | undefined;
  private themeKey = "";
  private emphasisKey = "";
  private shown = true;
  private alpha = 1;
  private current: StageContext;
  constructor(
    private readonly input: SpatialInput,
    private readonly callbacks: SpatialCallbacks,
  ) {
    this.current = input.context;
    this.parts = buildSpatialParts(input);
    const p = this.parts;
    this.orbit = createOrbit(p.canvas, {
      position: p.initial.position as [number, number, number],
      target: p.initial.target as [number, number, number],
      damping: false,
      interactive: p.interactive,
      mapDrag: (x, y) =>
        orbitDrag(
          p.panel.delta({ x, y }, p.canvas.getBoundingClientRect()),
          this.gestureOrientation,
        ),
      onChange: () => {
        this.changed();
      },
      onTap: (x, y) => {
        const point = p.panel.ndc({ x, y }, p.canvas.getBoundingClientRect()),
          id = point && pickAt(point, p.camera, p.graph.root);
        if (id) this.callbacks.select(`${input.node.id}.${id}`);
      },
    });
    const stopPieces = bindSpatialManipulation({
        parts: p,
        input,
        callbacks,
        context: () => this.current,
      }),
      stopCamera = this.gestures();
    this.stop = () => {
      stopPieces();
      stopCamera();
    };
    input.host.append(p.viewport);
    try {
      this.update(
        input.context,
        resolvePoses(input.stage, input.context).get(input.node.id),
        resolveStage(input.stage, input.context).find((n) => n.source.id === input.node.id)
          ?.transform,
      );
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  baseline(): MotionFrame {
    const result: Record<string, MotionFrame[string]> = {};
    for (const e of this.parts.graph.entries)
      result[`${this.input.node.id}.${e.node.id}`] = {
        position: e.node.transform.position,
        scale: e.node.transform.scale,
        rotation: e.node.transform.rotation,
        visible: Number(e.node.look.visible),
        opacity: 1,
      };
    result[`_camera.${this.parts.view.id}`] = {
      position: this.parts.initial.position,
      target: this.parts.initial.target,
      ...(this.parts.initial.quaternion ? { quaternion: this.parts.initial.quaternion } : {}),
      ...(this.parts.initial.distance === undefined
        ? {}
        : { distance: this.parts.initial.distance }),
    };
    return result;
  }
  restoreCamera(): void {
    this.userCamera = true;
    this.pose = undefined;
  }
  update(context: StageContext, own: NodePose = {}, matrix: Matrix2 = [1, 0, 0, 1, 0, 0]): void {
    if (this.disposed) return;
    this.current = context;
    this.retheme(context);
    updateGraph(this.parts.graph, { ...context.params, stageTime: context.time ?? 0 });
    applySpatialPose(this.parts.graph, this.input.node.id, context.pose ?? {});
    updatePieceKeys(this.parts);
    this.layout(context, matrix);
    this.updateCamera(context);
    this.emphasis(context);
    const shown = this.show(own);
    if (this.visible && shown) this.parts.renderer.draw(this.parts.scene, this.parts.camera);
  }
  private show(own: NodePose): boolean {
    const shown =
      Number(own["visible"] ?? 1) > 0 &&
      Number(own["opacity"] ?? 1) > 0 &&
      this.parts.panel.drawable();
    if (!shown && this.parts.element.contains(this.parts.element.ownerDocument.activeElement)) {
      this.input.host.tabIndex = -1;
      this.input.host.focus({ preventScroll: true });
    }
    this.shown = shown;
    this.alpha = visualAlpha(own);
    this.parts.element.hidden = !shown;
    this.parts.element.inert = !shown;
    this.parts.element.style.opacity = String(this.alpha);
    return shown;
  }

  private updateCamera(context: StageContext): void {
    const pose = context.pose?.[`_camera.${this.parts.view.id}`],
      next = cameraPose(
        pose,
        this.userCamera
          ? {
              position: orbitPosition(this.orbit.state()),
              target: this.orbit.state().target,
            }
          : this.parts.initial,
      );
    if (pose !== this.pose) {
      this.pose = pose;
      this.applying = true;
      try {
        this.orbit.move(
          next.position as [number, number, number],
          next.target as [number, number, number],
          0,
        );
      } finally {
        this.applying = false;
      }
    }
    setSpatialCamera(this.parts.camera, next, this.box.width / this.box.height);
  }
  private emphasis(context: StageContext): void {
    const key = JSON.stringify([
      context.selection,
      context.highlight,
      context.theme.accent,
      this.parts.graph.revision,
    ]);
    if (key === this.emphasisKey) return;
    this.emphasisKey = key;
    const selected = new Set([...(context.selection ?? []), ...(context.highlight ?? [])]);
    for (const e of this.parts.graph.entries)
      setEmphasis(
        e.content,
        selected.has(`${this.input.node.id}.${e.node.id}`) ? "selected" : "none",
        context.theme.accent,
      );
  }
  private retheme(context: StageContext): void {
    const key = JSON.stringify(context.theme);
    if (key === this.themeKey) return;
    this.themeKey = key;
    rethemeGraph(this.parts.graph, { ...context.theme, dark: context.theme.mode === "dark" });
    this.emphasisKey = "";
  }
  project(object: string | undefined, point: readonly number[]): Point | undefined {
    if (!this.shown) return undefined;
    if (point.length !== 3 || !point.every(Number.isFinite))
      throw new Error("invalid projected point");
    const p = new Vector3(...(point as [number, number, number]));
    if (object) {
      const entry = this.parts.graph.byId.get(object);
      if (!entry || !shownObject(entry.wrapper)) return undefined;
      p.applyMatrix4(entry.wrapper.matrixWorld);
    }
    const screen = projectPoint(p.toArray(), this.parts.camera, this.box);
    if (!screen) return undefined;
    const projected = this.parts.panel.project(screen);
    return insideViewport(projected, this.box) ? { ...projected, opacity: this.alpha } : undefined;
  }
  frame(objects: readonly string[] | undefined, padding: number): MotionFrame[string] | undefined {
    const roots = objects
      ?.map((id) => this.parts.graph.byId.get(id)?.wrapper)
      .filter((o): o is NonNullable<typeof o> => o !== undefined) ?? [this.parts.graph.root];
    const pose = fitSpatialCamera(worldBounds(roots), this.parts.camera, padding);
    return pose ? { position: pose.position, target: pose.target } : undefined;
  }
  visibility(visible: boolean): void {
    this.visible = visible;
    if (!visible && this.ticket !== undefined) {
      cancelAnimationFrame(this.ticket);
      this.ticket = undefined;
    }
    if (visible) this.callbacks.repaint();
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.visibility(false);
    this.stop();
    this.orbit.dispose();
    this.parts.renderer.dispose();
    disposeGraph(this.parts.graph);
    this.parts.viewport.remove();
  }
  private layout(context: StageContext, matrix: Matrix2): void {
    const view = stageViewports(this.input.stage, context).find((v) => v.id === this.parts.view.id);
    if (!view) return;
    const old = this.box;
    this.box = view.box;
    this.parts.panel = new SpatialPanel(this.box, matrix);
    Object.assign(this.parts.viewport.style, {
      left: `${String(this.box.x)}px`,
      top: `${String(this.box.y)}px`,
      width: `${String(this.box.width)}px`,
      height: `${String(this.box.height)}px`,
    });
    Object.assign(this.parts.element.style, {
      left: "0px",
      top: "0px",
      width: `${String(this.box.width)}px`,
      height: `${String(this.box.height)}px`,
      transformOrigin: "0 0",
      transform: `matrix(${matrix.join(",")})`,
    });
    if (old.width !== this.box.width || old.height !== this.box.height)
      this.parts.renderer.setSize(this.box.width, this.box.height);
  }
  private changed(): void {
    if (this.disposed || this.applying || !this.visible || this.ticket !== undefined) return;
    this.ticket = requestAnimationFrame(() => {
      this.ticket = undefined;
      const p = readerOrbitPose(
        orbitPosition(this.orbit.state()),
        this.orbit.state().target,
        this.gestureOrientation,
      );
      this.pose = undefined;
      this.callbacks.camera(this.parts.view.id, p);
      this.callbacks.repaint();
    });
  }
  private grabCamera(): void {
    const { camera } = this.parts,
      target = this.orbit.state().target;
    this.gestureOrientation = orbitOrientation(camera, target);
    this.applying = true;
    try {
      this.orbit.move(camera.position.toArray(), target, 0);
    } finally {
      this.applying = false;
    }
    this.userCamera = true;
    this.callbacks.relinquish(`_camera.${this.parts.view.id}`);
  }
  private gestures(): () => void {
    const grab = this.grabCamera.bind(this);
    const key = (e: KeyboardEvent) => {
      if (e.key.startsWith("Arrow")) {
        grab();
        this.orbit.rotate(
          e.key === "ArrowLeft" ? -0.1 : e.key === "ArrowRight" ? 0.1 : 0,
          e.key === "ArrowUp" ? -0.1 : e.key === "ArrowDown" ? 0.1 : 0,
        );
        e.preventDefault();
      }
    };
    const { canvas, element } = this.parts;
    canvas.addEventListener("pointerdown", grab, true);
    canvas.addEventListener("wheel", grab, true);
    element.addEventListener("keydown", key);
    return () => {
      canvas.removeEventListener("pointerdown", grab, true);
      canvas.removeEventListener("wheel", grab, true);
      element.removeEventListener("keydown", key);
    };
  }
}

function shownObject(object: Object3D): boolean {
  let current: Object3D | null = object;
  while (current) {
    if (!current.visible) return false;
    current = current.parent;
  }
  return true;
}

function insideViewport(point: Point, box: Bounds): boolean {
  const epsilon = 1e-7;
  return (
    point.x >= box.x - epsilon &&
    point.x <= box.x + box.width + epsilon &&
    point.y >= box.y - epsilon &&
    point.y <= box.y + box.height + epsilon
  );
}
