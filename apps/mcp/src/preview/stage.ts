import {
  compileStage,
  renderStage,
  baseStageFrame,
  StagePlayer,
  type StageContext,
} from "@aporia/scene-stage";
import type { RenderResult, VNode } from "@aporia/scene-runtime";
import { stagePresentation } from "../shared/stage-presentation.js";
import { previewPalette } from "./png.js";
export interface StageSample {
  readonly from: string;
  readonly to: string;
  readonly progress: number;
}
export async function stagePreview(
  rendered: RenderResult,
  spec: unknown,
  options: {
    assets?: Readonly<Record<string, string>>;
    locale: string;
    theme: "light" | "dark";
    presentation?: string;
    transition?: StageSample;
  },
): Promise<VNode> {
  if (rendered.externals.some((slot) => slot.type !== "stage"))
    throw new Error("external 3D/sandbox engines require actual browser inspection");
  const { prepareStage } = await import("@aporia/scene-stage/prepare"),
    replacements = new Map<string, VNode>();
  for (const slot of rendered.externals) {
    const stage = compileStage(slot.props["composition"]);
    if (stage.order.some((n) => n.kind === "space3d"))
      throw new Error("WebGL stage views require actual host-browser inspection");
    const context: StageContext = {
      width: slot.box.width,
      height: slot.box.height,
      locale: options.locale,
      params: slot.scope,
      namespace: slot.id,
      prepared: await prepareStage(stage, options.assets),
      assets: assetContext(options),
      theme: theme(options.theme),
    };
    const presentation = stagePresentation(
      spec,
      slot.id,
      options.transition?.from ?? options.presentation,
    );
    let pose: StageContext["pose"] = {};
    if (presentation) {
      const player = new StagePlayer(
        presentation,
        { now: () => 0, request: () => 0, cancel: () => {} },
        {
          base: () => baseStageFrame(stage, context),
          apply: (frame) => {
            pose = frame;
          },
        },
      );
      if (options.transition) {
        player.go(options.transition.to, true);
        player.seek(options.transition.progress);
      }
      player.dispose();
    } else if (options.presentation || options.transition)
      throw new Error("the draft has no presentation states");
    replacements.set(slot.id, renderStage(stage, { ...context, pose }));
  }
  return previewBounds(replace(rendered.tree, replacements), rendered, replacements, spec);
}
function replace(node: VNode, marks: ReadonlyMap<string, VNode>): VNode {
  const id = node.attrs["data-external"],
    replacement = typeof id === "string" ? marks.get(id) : undefined;
  return replacement
    ? { ...node, children: [replacement] }
    : {
        ...node,
        children: node.children.map((child) =>
          typeof child === "object" ? replace(child, marks) : child,
        ),
      };
}
function theme(name: "light" | "dark"): StageContext["theme"] {
  const p = previewPalette[name];
  return {
    mode: name,
    ink: p["--scene-ink"],
    muted: p["--scene-muted"],
    accent: p["--scene-accent"],
    tension: p["--scene-tension"],
    background: p["--scene-surface"],
  };
}

function previewBounds(
  tree: VNode,
  rendered: RenderResult,
  replacements: ReadonlyMap<string, VNode>,
  spec: unknown,
): VNode {
  const overflows = rendered.externals.filter(
    (slot) => heightOf(replacements.get(slot.id)) > slot.box.height + 0.1,
  );
  if (!overflows.length) return tree;
  const slot = overflows[0];
  if (!slot) return tree;
  if (rendered.externals.length !== 1 || !singleStage(spec))
    throw new Error(
      "responsive stage exceeds its reserved region; give linked regions enough height",
    );
  const extra = heightOf(replacements.get(slot.id)) - slot.box.height;
  const height = Math.ceil(Number(tree.attrs["height"]) + extra),
    view = String(tree.attrs["viewBox"]).split(/\s+/).map(Number);
  if (height > 4000) throw new Error("stage exceeds content height budget");
  return {
    ...tree,
    attrs: {
      ...tree.attrs,
      height,
      viewBox: `${String(view[0])} ${String(view[1])} ${String(view[2])} ${String(height)}`,
    },
  };
}

function singleStage(spec: unknown): boolean {
  const primitives = (spec as { primitives?: unknown[] }).primitives;
  return Array.isArray(primitives) && primitives.length === 1;
}

function heightOf(tree: VNode | undefined): number {
  return Number(tree?.attrs["height"] ?? 0);
}

function assetContext(options: {
  assets?: Readonly<Record<string, string>>;
}): Readonly<Record<string, string>> {
  return options.assets ?? {};
}
