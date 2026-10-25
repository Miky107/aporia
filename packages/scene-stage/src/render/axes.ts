import { h, type VNode } from "@aporia/scene-runtime/vdom";
import type { ResolvedNode, StageContext } from "../types.js";

export function axes(node: ResolvedNode, context: StageContext): VNode[] {
  const p = node.props,
    n = node.source,
    w = Number(p["width"]),
    height = Number(p["height"]);
  const x0 = (-n.domain[0] / (n.domain[1] - n.domain[0])) * w,
    y0 = (n.range[1] / (n.range[1] - n.range[0])) * height;
  const nodes: VNode[] = [
    h("path", {
      d: `M0,${String(y0)}H${String(w)}M${String(x0)},0V${String(height)}`,
      fill: "none",
      stroke: "currentColor",
      "vector-effect": "non-scaling-stroke",
    }),
  ];
  const format = new Intl.NumberFormat(context.locale, { maximumFractionDigits: 3 });
  for (let i = 0; i <= n.columns; i++) {
    const x = (w * i) / n.columns,
      value = n.domain[0] + ((n.domain[1] - n.domain[0]) * i) / n.columns;
    nodes.push(
      h("path", {
        d: `M${String(x)},0V${String(height)}`,
        stroke: context.theme.muted,
        opacity: 0.15,
        "vector-effect": "non-scaling-stroke",
      }),
    );
    nodes.push(
      h(
        "text",
        {
          x,
          y: height + 18,
          "text-anchor": "middle",
          "font-size": 12,
          fill: "currentColor",
          stroke: "none",
        },
        [format.format(value)],
      ),
    );
  }
  nodes.push(...verticalTicks(node, context));
  return nodes;
}

function verticalTicks(node: ResolvedNode, context: StageContext): VNode[] {
  const p = node.props,
    w = Number(p["width"]),
    height = Number(p["height"]),
    nodes: VNode[] = [];
  const format = new Intl.NumberFormat(context.locale, { maximumFractionDigits: 3 });
  for (let i = 0; i <= node.source.rows; i++) {
    const y = (height * i) / node.source.rows,
      value =
        node.source.range[1] -
        ((node.source.range[1] - node.source.range[0]) * i) / node.source.rows;
    nodes.push(
      h("path", {
        d: `M0,${String(y)}H${String(w)}`,
        stroke: context.theme.muted,
        opacity: 0.15,
        "vector-effect": "non-scaling-stroke",
      }),
    );
    nodes.push(
      h(
        "text",
        {
          x: -8,
          y: y + 4,
          "text-anchor": "end",
          "font-size": 12,
          fill: "currentColor",
          stroke: "none",
        },
        [format.format(value)],
      ),
    );
  }
  return nodes;
}
