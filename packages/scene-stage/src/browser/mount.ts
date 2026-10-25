import { patch, type VNode } from "@aporia/scene-runtime/vdom";
import { toDom, applyDomPatch } from "@aporia/scene-runtime/dom";
import type { MotionClock, MotionFrame } from "@aporia/scene-runtime/motion";
import { compileStage } from "../compile.js";
import { renderStage } from "../render/index.js";
import { resolveStage } from "../resolve/index.js";
import { StagePlayer, type StagePresentation } from "../playback.js";
import type { CompiledStage, StageContext } from "../types.js";
import { bindGestures } from "./gestures.js";

export interface StageMountOptions {
  readonly context: StageContext;
  readonly presentation?: StagePresentation;
  readonly clock?: MotionClock;
  readonly reducedMotion?: boolean;
  readonly onHeight?: (height: number) => void;
  readonly onSelect?: (id: string) => void;
  readonly onParam?: (name: string, value: number, settled: boolean) => void;
}
export interface StageHandle {
  update(context: Partial<StageContext>): void;
  present(id: string, animate?: boolean): void;
  seek(progress: number): void;
  reverse(): void;
  visibility(visible: boolean): void;
  snapshot(): MotionFrame;
  dispose(): void;
}
const browserClock = (): MotionClock => ({
  now: () => performance.now(),
  request: (cb) => requestAnimationFrame(cb),
  cancel: (id) => {
    cancelAnimationFrame(id as number);
  },
});
/** Prepared geometry is committed in one paint; subsequent paints retain keyed DOM nodes. */
export function mountStage(
  host: HTMLElement,
  input: unknown,
  options: StageMountOptions,
): StageHandle {
  return mountCompiled(host, compileStage(input), options);
}
function mountCompiled(
  host: HTMLElement,
  stage: CompiledStage,
  options: StageMountOptions,
): StageHandle {
  let context = options.context,
    tree: VNode | undefined,
    root: Node | undefined,
    disposed = false;
  const paint = (): void => {
    if (disposed) return;
    const next = renderStage(stage, context);
    if (root && tree) root = applyDomPatch(root, patch(tree, next));
    else {
      root = toDom(next, host.ownerDocument);
      host.append(root);
    }
    tree = next;
    options.onHeight?.(Number(next.attrs["height"]));
  };
  const player = options.presentation
    ? new StagePlayer(options.presentation, options.clock ?? browserClock(), {
        base: () =>
          Object.fromEntries(
            resolveStage(stage, { ...context, pose: {} }).map((n) => [n.source.id, n.props]),
          ),
        apply: (pose) => {
          context = { ...context, pose };
          paint();
        },
        reducedMotion: options.reducedMotion ?? false,
      })
    : undefined;
  paint();
  const stop = mountGestures({
    root: root as Element,
    stage,
    get: () => context,
    set: (c) => {
      context = c;
    },
    player,
    paint,
    options,
  });
  return handle({
    player,
    paint,
    stop,
    get: () => context,
    set: (c) => {
      context = { ...context, ...c };
    },
    dispose: () => {
      disposed = true;
      root?.parentNode?.removeChild(root);
    },
  });
}
interface Session {
  readonly player: StagePlayer | undefined;
  readonly paint: () => void;
  readonly stop: () => void;
  readonly get: () => StageContext;
  readonly set: (context: Partial<StageContext>) => void;
  readonly dispose: () => void;
}
function handle(s: Session): StageHandle {
  let disposed = false;
  return {
    update: (c) => {
      if (!disposed) {
        s.set(c);
        s.paint();
      }
    },
    present: (id, animate = false) => {
      if (!disposed) s.player?.go(id, animate);
    },
    seek: (p) => {
      if (!disposed) s.player?.seek(p);
    },
    reverse: () => {
      if (!disposed) s.player?.reverse();
    },
    visibility: (visible) => {
      if (!disposed) {
        if (visible) s.player?.resume();
        else s.player?.pause();
      }
    },
    snapshot: () => s.player?.snapshot() ?? s.get().pose ?? {},
    dispose: () => {
      if (disposed) return;
      disposed = true;
      s.stop();
      s.player?.dispose();
      s.dispose();
    },
  };
}

interface GestureSession {
  root: Element;
  stage: CompiledStage;
  get: () => StageContext;
  set: (c: StageContext) => void;
  player: StagePlayer | undefined;
  paint: () => void;
  options: StageMountOptions;
}
function mountGestures(s: GestureSession): () => void {
  return bindGestures({
    root: s.root,
    stage: s.stage,
    context: s.get,
    relinquish: (id, properties) => s.player?.relinquish(id, properties),
    select: (id) => {
      s.set({ ...s.get(), selection: [id] });
      s.paint();
      s.options.onSelect?.(id);
    },
    parameter: (name, value, settled) => {
      s.set({ ...s.get(), params: { ...s.get().params, [name]: value } });
      s.paint();
      s.options.onParam?.(name, value, settled);
    },
  });
}
