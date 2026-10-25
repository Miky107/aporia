import type { CompiledStage, StageContext } from "../types.js";
import type { StageSpatial, SpatialCallbacks } from "../spatial/types.js";
import type { StageMountOptions } from "./mount.js";
import { StagePlayer, mergeFrames } from "../playback.js";
import { baseStageFrame } from "../frame.js";
import { renderStage } from "../render/index.js";
import { handoffFrame, type StageAppearance } from "./continuity.js";
export interface PreparedReplacement {
  context: StageContext;
  active: boolean;
  spatial?: StageSpatial;
  player?: StagePlayer;
  readonly host: HTMLElement;
}
/** Prepare a complete drawable state off-screen. Nothing owned by the current mount is changed. */
interface ReplacementInput {
  host: HTMLElement;
  stage: CompiledStage;
  options: StageMountOptions;
  callbacks: (enabled: () => boolean) => SpatialCallbacks;
  clock: NonNullable<StageMountOptions["clock"]>;
  paint: (context: StageContext) => void;
  current: () => StageContext;
  handoff?: StageAppearance;
}
export function prepareReplacement(input: ReplacementInput): PreparedReplacement {
  const { stage, options } = input,
    next: PreparedReplacement = {
      context: options.context,
      active: false,
      host: input.host.ownerDocument.createElement("div"),
    };
  try {
    if (stage.order.some((n) => n.kind === "space3d")) {
      if (!options.spatial)
        throw new Error("spatial composition requires the packaged spatial library");
      next.spatial = options.spatial(
        next.host,
        stage,
        next.context,
        input.callbacks(() => next.active),
      );
    }
    preparePlayer(input, next);
    next.spatial?.update(next.context);
    renderStage(stage, {
      ...next.context,
      project: (space, object, point, anchor) =>
        next.spatial?.project(space, object, point, anchor),
    });
    return next;
  } catch (error) {
    next.player?.dispose();
    next.spatial?.dispose();
    throw error;
  }
}
function preparePlayer(input: ReplacementInput, next: PreparedReplacement): void {
  const { options, stage } = input;
  if (!options.presentation) return;
  next.player = new StagePlayer(options.presentation, options.clock ?? input.clock, {
    base: () =>
      mergeFrames(
        baseStageFrame(stage, next.active ? input.current() : next.context),
        next.spatial?.baseline() ?? {},
      ),
    reducedMotion: options.reducedMotion ?? false,
    check: (pose) => {
      renderStage(stage, { ...(next.active ? input.current() : next.context), pose });
    },
    apply: (pose) => {
      next.context = { ...(next.active ? input.current() : next.context), pose };
      if (next.active) input.paint(next.context);
    },
  });
  if (input.handoff) {
    const base = mergeFrames(baseStageFrame(stage, next.context), next.spatial?.baseline() ?? {}),
      frame = handoffFrame(input.handoff, stage, base, options.presentation);
    next.player.prepareFrom(frame, input.handoff.state, options.presentation.initial)();
  }
}
