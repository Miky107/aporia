import { intersectParameterDomain } from "@aporia/core";
import { stageParameterRanges } from "../shared/stage-drags.js";
import { validatePreparedTransitions } from "./stage-transition-resources.js";
import {
  compileStage,
  resolveStage,
  baseStageFrame,
  renderStage,
  stageViewports,
  StagePlayer,
  validatePose,
  mergeFrames,
  type CompiledStage,
  type StageContext,
  type StagePresentation,
} from "@aporia/scene-stage";
import { targetExists, renderScene } from "@aporia/scene-runtime";
import { compileMotion } from "@aporia/scene-runtime/motion";
import { stagePresentation } from "../shared/stage-presentation.js";
import { presentationOf } from "@aporia/scene-runtime";
import { validateStageSpatial } from "./stage-spatial.js";
import type { SpecProblem } from "./validate.js";
const record = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
export function stagesOfSpec(spec: unknown): { id: string; composition: CompiledStage }[] {
  const primitives = record(spec)["primitives"];
  return Array.isArray(primitives)
    ? primitives
        .filter((p: unknown) => record(p)["type"] === "stage")
        .map((p: unknown) => ({
          id: String(record(p)["id"]),
          composition: compileStage(record(p)["composition"]),
        }))
    : [];
}
export function stageProblems(spec: unknown): SpecProblem[] {
  try {
    for (const s of stagesOfSpec(spec)) validateStageStates(spec, s);
    return [];
  } catch (error) {
    return [
      {
        code: "invalid_stage",
        path: "primitives",
        message: error instanceof Error ? error.message : String(error),
      },
    ];
  }
}
function stageContext(spec: unknown, id: string): StageContext {
  const params = renderScene(spec).externals.find((slot) => slot.id === id)?.scope ?? {};
  return {
    width: 640,
    height: 400,
    locale: "en",
    params,
    theme: {
      ink: "#111111",
      muted: "#888888",
      accent: "#3388bb",
      tension: "#cc7755",
      background: "#ffffff",
    },
  };
}
function validateStageStates(
  spec: unknown,
  s: { id: string; composition: CompiledStage },
  preparedContext?: StageContext,
): void {
  const presentation = stagePresentation(spec, s.id),
    context = preparedContext ?? stageContext(spec, s.id);
  readerDrags(spec, s.composition);
  Object.values(presentation?.states ?? {}).forEach((pose) => {
    Object.values(pose).forEach(validatePose);
  });
  if (
    !context.prepared &&
    s.composition.order.some((node) =>
      [node.from?.target, node.to?.target, node.place?.target, node.source].some((ref) =>
        ref?.includes("."),
      ),
    )
  )
    return;
  const base = baseStageFrame(s.composition, context);
  for (const pose of Object.values(presentation?.states ?? {})) {
    resolveStage(s.composition, { ...context, pose });
    stageViewports(s.composition, { ...context, pose });
  }
  if (presentation) validateTransitions({ spec, id: s.id, presentation, base });
}
function readerDrags(spec: unknown, stage: CompiledStage): void {
  const declarations = record(record(record(spec)["model"])["params"]);
  const names = stage.order
    .flatMap((node) => [node.drag?.x, node.drag?.y, ...(node.manipulate ?? []).map((b) => b.param)])
    .filter((name): name is string => name !== undefined);
  for (const name of names) {
    const declaration = record(declarations[name]),
      range = declaration["range"];
    if (
      !Object.hasOwn(declarations, name) ||
      declaration["owner"] === "agent" ||
      !Array.isArray(range)
    )
      throw new Error(`stage drag requires a reader-owned ranged parameter: ${name}`);
  }
  validateGestureDomains(stage, stageParameterRanges(spec));
}
function validateGestureDomains(
  stage: CompiledStage,
  domains: ReturnType<typeof stageParameterRanges>,
): void {
  for (const node of stage.order) {
    if (node.drag)
      for (const name of [node.drag.x, node.drag.y]) checkGestureDomain(domains, node.drag, name);
    for (const binding of node.manipulate ?? [])
      checkGestureDomain(domains, binding, binding.param);
  }
}
function checkGestureDomain(
  domains: ReturnType<typeof stageParameterRanges>,
  bounds: { min: number; max: number },
  name: string | undefined,
): void {
  const domain = name === undefined ? undefined : domains[name];
  if (domain) intersectParameterDomain(domain, bounds);
}

function validateTransitions(input: {
  spec: unknown;
  id: string;
  presentation: StagePresentation;
  base: ReturnType<typeof mergeFrames>;
}): void {
  for (const t of input.presentation.transitions ?? []) {
    const player = new StagePlayer(
      { ...input.presentation, initial: t.from },
      { now: () => 0, request: () => 0, cancel: () => {} },
      { base: () => input.base, apply: () => {} },
    );
    try {
      player.go(t.to, true);
    } finally {
      player.dispose();
    }
    const compiled = compileMotion(
      t.clips,
      mergeFrames(input.base, input.presentation.states[t.from] ?? {}),
    );
    for (const lane of compiled.lanes) {
      if (!targetExists(input.spec, `${input.id}.${lane.target}`))
        throw new Error(`unknown choreography target: ${input.id}.${lane.target}`);
      validatePose({ [lane.property]: lane.tracks.at(-1)?.to ?? 0 });
    }
  }
}
export async function prepareStageResources(
  spec: unknown,
  assets: Readonly<Record<string, string>> = {},
): Promise<void> {
  const stages = stagesOfSpec(spec);
  if (!stages.length) return;
  const { prepareStage } = await import("@aporia/scene-stage/prepare");
  for (const stage of stages) {
    const prepared = await prepareStage(stage.composition, assets);
    const context = { ...stageContext(spec, stage.id), prepared, assets };
    validateStageStates(spec, stage, context);
    renderStage(stage.composition, context);
    await validateStageSpatial(stage.composition, context);
    const states = stagePresentation(spec, stage.id)?.states ?? {};
    for (const [id, pose] of Object.entries(states)) {
      const state = {
        ...context,
        pose,
        params: { ...context.params, ...presentationOf(spec)?.states[id]?.params },
      };
      renderStage(stage.composition, state);
      await validateStageSpatial(stage.composition, state);
    }
    await validatePreparedTransitions(spec, stage, context);
  }
}
