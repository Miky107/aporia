import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { drawGraph } from "../graph-nodes/draw.js";
import type { RenderCtx } from "../types.js";
import { CAPTION_H, captionNode } from "./caption.js";
import { parseAutomaton } from "./automaton.js";
import { automatonGraph } from "./graph.js";

/** O(S+T) The automaton keyed by id: states and transitions, the current state accented, and a caption with the start, the word and the verdict. */
export function renderStateMachine(props: Props, ctx: RenderCtx): VNode[] {
  const id = asString(props["id"], "");
  const a = parseAutomaton(props);
  const body = drawGraph(automatonGraph(a), ctx, {
    orientations: ["LR", "TB"],
    emphasis: "node",
    bottom: CAPTION_H,
  });
  return [
    h("g", { "data-key": id, "data-primitive": "state-machine", "data-id": id }, [
      ...body,
      captionNode(a, ctx),
    ]),
  ];
}
