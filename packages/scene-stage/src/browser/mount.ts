import { browserTextMetrics, type BrowserTextMetrics } from "./text-metrics.js";
import { parameterHandoffs, type PieceInput } from "./parameter-handoff.js";
import { handoffFrame, type StageAppearance } from "./continuity.js";
export type { StageAppearance } from "./continuity.js";
import { patch, type VNode } from "@aporia/scene-runtime/vdom";
import { toDom, applyDomPatch } from "@aporia/scene-runtime/dom";
import type { MotionClock, MotionFrame } from "@aporia/scene-runtime/motion";
import { frame2d } from "../geometry/viewports.js";
import { compileStage } from "../compile.js";
import { renderStage } from "../render/index.js";
import type { SpatialFactory, StageSpatial, SpatialCallbacks } from "../spatial/types.js";
import { prepareReplacement } from "./replacement.js";
import { mergeFrames, StagePlayer, type StagePresentation } from "../playback.js";
import { baseStageFrame } from "../frame.js";
import type { CompiledStage, StageContext, Point, ProjectionAnchor } from "../types.js";
import { bindGestures } from "./gestures.js";
export interface StageMountOptions {
  readonly onSpatial?: (available: boolean) => void;
  readonly context: StageContext;
  readonly spatial?: SpatialFactory;
  readonly onCamera?: (id: string, pose: MotionFrame[string]) => void;
  readonly presentation?: StagePresentation;
  readonly clock?: MotionClock;
  readonly reducedMotion?: boolean;
  readonly onHeight?: (height: number) => void;
  readonly onSelect?: (id: string) => void;
  readonly onParam?: (name: string, value: number, settled: boolean) => void;
}
export interface StageHandle {
  hasSpatial?(): boolean;
  appearance?(): StageAppearance;
  prepareHandoff?(prior: StageAppearance): { commit(): void; activate(): void } | undefined;
  update(context: Partial<StageContext>): void;
  input?(params: StageContext["params"], names?: readonly string[]): void;
  replace(input: unknown, options: StageMountOptions, animate?: boolean): void;
  present(id: string, animate?: boolean): void;
  preparePresentation?(id: string, animate?: boolean): () => void;
  seek(progress: number): void;
  reverse(): void;
  visibility(visible: boolean): void;
  snapshot(): MotionFrame;
  restoreCamera(id: string, pose: MotionFrame[string]): void;
  resetView(): void;
  frame(
    view: string,
    objects?: readonly string[],
    padding?: number,
  ): MotionFrame[string] | undefined;
  project(
    space: string,
    object?: string,
    point?: readonly number[],
    anchor?: ProjectionAnchor,
  ): Point | undefined;
  dispose(): void;
}
const browserClock = (): MotionClock => ({
  now: () => performance.now(),
  request: (cb) => requestAnimationFrame(cb),
  cancel: (id) => {
    cancelAnimationFrame(id as number);
  },
});
/** The host prepares resources first; painting uses retained keyed DOM and retained WebGL views. */
export function mountStage(
  host: HTMLElement,
  input: unknown,
  options: StageMountOptions,
): StageHandle {
  const mount = new StageMount(host, compileStage(input), options);
  try {
    mount.start();
    return mount;
  } catch (error) {
    mount.dispose();
    throw error;
  }
}
class StageMount implements StageHandle {
  private tree: VNode | undefined;
  private root: Element | undefined;
  private player: StagePlayer | undefined;
  private spatial: StageSpatial | undefined;
  private stop: (() => void) | undefined;
  private context: StageContext;
  private disposed = false;
  private readonly textMetrics: BrowserTextMetrics | undefined;
  private visible = true;
  private spatialAvailable = false;
  private reportedHeight = NaN;
  private allocatedHeight = NaN;
  private reportingHeight = false;
  private pieces = new Map<string, PieceInput>();
  constructor(
    private readonly host: HTMLElement,
    private stage: CompiledStage,
    private options: StageMountOptions,
  ) {
    this.textMetrics = browserTextMetrics(host, () => {
      this.paint();
    });
    this.context = this.textMetrics?.context(options.context) ?? options.context;
  }
  start(): void {
    this.mountSpatial();
    this.player = this.options.presentation
      ? new StagePlayer(this.options.presentation, this.options.clock ?? browserClock(), {
          base: () =>
            mergeFrames(baseStageFrame(this.stage, this.context), this.spatial?.baseline() ?? {}),
          apply: (pose) => {
            this.context = { ...this.context, pose };
            this.paint();
          },
          reducedMotion: this.options.reducedMotion ?? false,
          check: (pose) => {
            renderStage(this.stage, { ...this.context, pose });
          },
        })
      : undefined;
    this.paint();
    this.bind();
  }
  private mountSpatial(): void {
    if (!this.stage.order.some((n) => n.kind === "space3d")) return;
    if (!this.options.spatial)
      throw new Error("spatial composition requires the packaged spatial library");
    this.host.style.position = "relative";
    this.spatial = this.options.spatial(this.host, this.stage, this.context, this.callbacks());
  }
  private callbacks(enabled: () => boolean = () => true): SpatialCallbacks {
    return {
      repaint: () => {
        if (!this.disposed && enabled()) this.paint();
      },
      relinquish: (id, properties) => {
        if (!this.disposed && enabled()) this.player?.relinquish(id, properties);
      },
      select: (id) => {
        if (this.disposed || !enabled()) return;
        this.context = { ...this.context, selection: [id] };
        this.paint();
        this.options.onSelect?.(id);
      },
      parameter: (name, value, settled, piece) => {
        if (this.disposed || !enabled()) return;
        if (piece && !this.pieces.has(piece.id)) {
          const axis = { x: 0, y: 1, z: 2 }[piece.axis];
          this.pieces.set(piece.id, {
            param: name,
            axis,
            position: piece.position,
          });
        }
        this.input({ [name]: value });
        this.options.onParam?.(name, value, settled);
      },
      camera: (id, pose) => {
        if (this.disposed || !enabled()) return;
        this.restoreCamera(id, pose);
        this.options.onCamera?.(id, pose);
      },
    };
  }
  restoreCamera(id: string, pose: MotionFrame[string]): void {
    if (this.disposed) return;
    const key = `_camera.${id}`;
    this.spatial?.restoreCamera?.(id);
    this.context = { ...this.context, pose: { ...this.context.pose, [key]: pose } };
    if (this.player) this.player.override(key, pose);
    else this.paint();
  }
  private syncPieces(): void {
    for (const [id, piece] of this.pieces) {
      const position = [...piece.position];
      position[piece.axis] = this.context.params[piece.param] ?? 0;
      const pose = { ...this.context.pose?.[id], position };
      this.context = { ...this.context, pose: { ...this.context.pose, [id]: pose } };
      this.player?.override(id, pose);
    }
  }
  private paint(): void {
    if (this.disposed) return;
    this.context = this.textMetrics?.context(this.context) ?? this.context;
    this.spatial?.update(this.context);
    const next = renderStage(this.stage, {
      ...this.context,
      project: (space, object, point, anchor) =>
        this.spatial?.project(space, object, point, anchor),
    });
    if (this.root && this.tree)
      this.root = applyDomPatch(this.root, patch(this.tree, next)) as Element;
    else {
      this.root = toDom(next, this.host.ownerDocument);
      this.host.append(this.root);
    }
    this.tree = next;
    const available = this.hasSpatial();
    if (available !== this.spatialAvailable) {
      this.spatialAvailable = available;
      this.options.onSpatial?.(available);
    }
    this.reportHeight(Number(next.attrs["height"]));
  }
  hasSpatial(): boolean {
    return !this.disposed && (this.spatial?.hasSpatial?.() ?? Boolean(this.spatial));
  }
  private reportHeight(height: number): void {
    const allocated = this.context.height,
      changed = allocated !== this.allocatedHeight;
    this.allocatedHeight = allocated;
    if (
      this.reportingHeight ||
      (height === this.reportedHeight && (!changed || height <= allocated + 0.5))
    )
      return;
    this.reportedHeight = height;
    this.reportingHeight = true;
    try {
      this.options.onHeight?.(height);
    } finally {
      this.reportingHeight = false;
    }
  }
  private bind(): void {
    if (!this.root) return;
    this.stop = bindGestures({
      root: this.root,
      stage: this.stage,
      context: () => this.context,
      relinquish: (id, properties) => this.player?.relinquish(id, properties),
      select: (id) => {
        this.context = { ...this.context, selection: [id] };
        this.paint();
        this.options.onSelect?.(id);
      },
      parameter: (name, value, settled) => {
        this.input({ [name]: value });
        this.options.onParam?.(name, value, settled);
      },
    });
  }
  input(params: StageContext["params"], names?: readonly string[]): void {
    if (this.disposed) return;
    if (this.player)
      for (const input of parameterHandoffs(this.stage, this.context, params, names)) {
        if (input.piece && !this.pieces.has(input.id)) this.pieces.set(input.id, input.piece);
        this.player.relinquish(input.id, input.properties);
      }
    this.update({ params: { ...this.context.params, ...params } });
  }
  update(context: Partial<StageContext>): void {
    if (this.disposed) return;
    const next = { ...this.context, ...context };
    this.context = this.textMetrics?.context(next) ?? next;
    this.syncPieces();
    this.paint();
  }
  replace(input: unknown, given: StageMountOptions, animate = false): void {
    if (this.disposed) return;
    const options = {
      ...given,
      context: this.textMetrics?.context(given.context) ?? given.context,
    };
    const stage = compileStage(input),
      appearance = this.appearance(),
      oldSpatial = this.spatial;
    const focused = focusedNode(this.host);
    const next = prepareReplacement({
      host: this.host,
      stage,
      options,
      clock: browserClock(),
      callbacks: (enabled) => this.callbacks(enabled),
      current: () => this.context,
      ...(animate ? { handoff: appearance } : {}),
      paint: (context) => {
        this.context = context;
        this.paint();
      },
    });
    this.pieces.clear();
    this.stop?.();
    this.player?.dispose();
    this.spatial = next.spatial;
    this.player = next.player;
    this.stage = stage;
    this.options = options;
    this.context = next.context;
    this.host.append(...Array.from(next.host.childNodes));
    next.active = true;
    this.paint();
    this.bind();
    restoreFocus(this.host, focused);
    oldSpatial?.dispose();
    this.visibility(this.visible);
  }
  resetView(): void {
    if (this.disposed) return;
    const baseline = mergeFrames(
      baseStageFrame(this.stage, this.context),
      this.spatial?.baseline() ?? {},
    );
    for (const [id, pose] of Object.entries(baseline))
      if (id.startsWith("_camera.")) {
        this.restoreCamera(id.slice(8), pose);
        this.options.onCamera?.(id.slice(8), pose);
      }
    this.paint();
  }
  present(id: string, animate = false): void {
    this.preparePresentation(id, animate)();
  }
  preparePresentation(id: string, animate = false): () => void {
    if (this.disposed) return () => {};
    const commit = this.player?.prepare(id, animate);
    return () => {
      if (this.disposed) return;
      commit?.();
      this.pieces.clear();
    };
  }
  seek(progress: number): void {
    if (!this.disposed) this.player?.seek(progress);
  }
  reverse(): void {
    if (!this.disposed) this.player?.reverse();
  }
  visibility(visible: boolean): void {
    if (this.disposed) return;
    this.visible = visible;
    this.spatial?.visibility(visible);
    if (visible) this.player?.resume();
    else this.player?.pause();
  }
  snapshot(): MotionFrame {
    return this.disposed ? {} : (this.player?.snapshot() ?? this.context.pose ?? {});
  }
  appearance(): StageAppearance {
    return {
      stage: this.stage,
      frame: mergeFrames(
        mergeFrames(baseStageFrame(this.stage, this.context), this.spatial?.baseline() ?? {}),
        this.snapshot(),
      ),
      state: this.player?.stateId(),
    };
  }
  prepareHandoff(prior: StageAppearance): { commit(): void; activate(): void } | undefined {
    if (this.disposed || !this.player || !this.options.presentation) return;
    const base = mergeFrames(
        baseStageFrame(this.stage, this.context),
        this.spatial?.baseline() ?? {},
      ),
      frame = handoffFrame(prior, this.stage, base, this.options.presentation),
      commit = this.player.prepareFrom(frame, prior.state, this.options.presentation.initial);
    return {
      commit: () => {
        commit();
        this.pieces.clear();
      },
      activate: () => {
        if (this.visible && !this.disposed) this.player?.resume();
      },
    };
  }
  frame(
    view: string,
    objects?: readonly string[],
    padding?: number,
  ): MotionFrame[string] | undefined {
    if (this.disposed) return undefined;
    return (
      this.spatial?.frame(view, objects, padding) ??
      frame2d(this.stage, this.context, {
        view,
        objects:
          objects ??
          this.stage.order
            .filter((n) => n.kind !== "group" && !n.definition && !n.project)
            .map((n) => n.id),
        ...(padding === undefined ? {} : { margin: padding }),
      })
    );
  }
  project(
    space: string,
    object?: string,
    point: readonly number[] = [0, 0, 0],
    anchor?: ProjectionAnchor,
  ): Point | undefined {
    return this.disposed ? undefined : this.spatial?.project(space, object, point, anchor);
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.textMetrics?.dispose();
    this.pieces.clear();
    this.stop?.();
    this.player?.dispose();
    this.spatial?.dispose();
    this.root?.remove();
    this.stop = undefined;
    this.player = undefined;
    this.spatial = undefined;
    this.tree = undefined;
    this.root = undefined;
    // Release potentially large prepared geometry even if a caller retains the disposed handle.
    this.context = {
      ...this.context,
      prepared: { math: {}, primitives: {} },
      params: {},
      pose: {},
      assets: {},
    };
    this.stage = compileStage({ nodes: [{ id: "disposed", kind: "group" }] });
    this.options = { context: this.context };
  }
}
function focusedNode(host: HTMLElement): string | undefined {
  const focused = host.ownerDocument.activeElement;
  return focused && host.contains(focused)
    ? (focused.closest("[data-stage-node]")?.getAttribute("data-stage-node") ?? undefined)
    : undefined;
}
function restoreFocus(host: HTMLElement, id: string | undefined): void {
  if (!id) return;
  const node = host.querySelector<SVGElement>(`[data-stage-node="${id}"][tabindex]`);
  node?.focus({ preventScroll: true });
}
