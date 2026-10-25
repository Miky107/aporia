import { h, type VNode } from "@aporia/scene-runtime/vdom";
import { resolveStage } from "../resolve/index.js";
import type { CompiledStage, StageContext } from "../types.js";
import { paintNode } from "./node.js";
import { resourceId } from "./ids.js";
import { definitions, inside } from "./definitions.js";
import { overlay } from "./overlays.js";
import { nodeViewport, stageViewports, type Viewport } from "../geometry/viewports.js";
import type { ResolvedNode } from "../types.js";
import { STAGE_LIMITS } from "../schema.js";

export function renderStage(stage: CompiledStage, given: StageContext): VNode {
  const context = styledContext(stage, given);
  const nodes = resolveStage(stage, context),
    defined = stage.order.filter((n) => n.definition);
  const visible = nodes.filter((n) => !defined.some((d) => inside(stage, n.source.id, d.id)));
  let views = stageViewports(stage, context);
  const height = Math.max(
    context.height,
    ...views.map((v) => v.box.y + v.box.height),
    ...(stage.spec.responsive && !stage.spec.viewports?.length
      ? visible.map((n) => n.bounds.y + n.bounds.height + 16)
      : []),
  );
  if (height > STAGE_LIMITS.height) throw new Error("stage exceeds content height budget");
  if (!stage.spec.viewports?.length)
    views = views.map((v) => ({ ...v, box: { ...v.box, height } }));
  return h(
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      width: context.width,
      height,
      viewBox: `0 0 ${String(stage.spec.responsive ? context.width : stage.spec.viewBox[0])} ${String(height)}`,
      style: "position:relative;z-index:1;pointer-events:none",
      role: "group",
      "aria-label": stage.spec.caption ?? stage.spec.fallback ?? "",
      lang: context.locale,
    },
    [
      definitions(stage, nodes, context),
      ...views.map((view) =>
        viewport(
          stage,
          view,
          visible.filter((n) => !n.source.project),
          context,
        ),
      ),
      ...visible.filter((n) => n.source.project).map((n) => clipAncestors(stage, n, context)),
    ],
  );
}
function viewport(
  stage: CompiledStage,
  view: Viewport,
  nodes: readonly ResolvedNode[],
  context: StageContext,
): VNode {
  const clip = resourceId(context, `viewport-${view.id}`),
    b = view.box;
  const marks = nodes
    .filter((n) => nodeViewport(stage, n.source.id) === view.id)
    .map((n) => clipAncestors(stage, n, context));
  return h(
    "g",
    { "data-key": view.id, "data-stage-viewport": view.id, "clip-path": `url(#${clip})` },
    [
      h("defs", {}, [h("clipPath", { id: clip }, [h("rect", { ...b })])]),
      h("g", { "data-stage-body": "true", transform: `matrix(${view.matrix.join(" ")})` }, marks),
    ],
  );
}

function clipAncestors(stage: CompiledStage, node: ResolvedNode, context: StageContext): VNode {
  let body = h("g", {}, [paintNode(node, context), ...overlay(node, context)]);
  let ancestor = stage.byId.get(node.source.id);
  while (ancestor) {
    const a = ancestor;
    body = h(
      "g",
      {
        ...(a.clip ? { "clip-path": `url(#${resourceId(context, `clip-${a.clip}`)})` } : {}),
        ...(a.mask ? { mask: `url(#${resourceId(context, `mask-${a.mask}`)})` } : {}),
      },
      [body],
    );
    ancestor = stage.byId.get(a.parent ?? "");
  }
  return { ...body, attrs: { ...body.attrs, "data-key": node.source.id } };
}

function styledContext(stage: CompiledStage, context: StageContext): StageContext {
  if (!stage.spec.palette) return context;
  const roles = Object.fromEntries(
    Object.entries(stage.spec.palette).map(([role, value]) => [
      role,
      typeof value === "string" ? value : value[context.theme.mode ?? "light"],
    ]),
  );
  return { ...context, theme: { ...context.theme, roles: { ...roles, ...context.theme.roles } } };
}
