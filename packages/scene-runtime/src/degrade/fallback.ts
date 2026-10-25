import { PRIMITIVES } from "../catalog/index.js";
import { tableFallback as annotatedTextTable } from "../primitives/annotated-text/degrade.js";
import { tableFallback as argumentMapTable } from "../primitives/argument-map/degrade.js";
import { tableFallback as barTable } from "../primitives/bar/degrade.js";
import { tableFallback as matrixHeatTable } from "../primitives/matrix-heat/degrade.js";
import { tableFallback as scatterTable } from "../primitives/scatter/degrade.js";
import { tableFallback as graphNodesTable } from "../primitives/graph-nodes/degrade.js";
import { tableFallback as partsMapTable } from "../primitives/parts-map/degrade.js";
import { tableFallback as assemblyTable } from "../primitives/assembly/degrade.js";
import { toTextFrame as codeText } from "../primitives/code/degrade.js";
import { tableFallback as illustrationTable } from "../primitives/illustration/degrade.js";
import { toHighlight as predictionHighlight } from "../primitives/prediction-overlay/degrade.js";
import { toTextFrame as sandboxText } from "../primitives/sandbox/degrade.js";
import { tableFallback as space3dTable } from "../primitives/space3d/degrade.js";
import { toGraphNodes as stateMachineToGraph } from "../primitives/state-machine/degrade.js";
import { tableFallback as timelineTable } from "../primitives/timeline/degrade.js";
import { toGraphNodes } from "../primitives/tree/degrade.js";
import { toSegment } from "../primitives/vector/degrade.js";
import type { PrimitiveDef, RenderCtx, RendererMap } from "../primitives/types.js";
import { asString, isRecord, type Props } from "../props/read.js";

/** Props the degraded form needs, derived from the failed primitive's props. */
type PropsMap = (props: Props, ctx: RenderCtx) => Props;

const AREA_TO_CURVE: PropsMap = (props, ctx) => {
  const under = ctx.primitives.find((p) => p["id"] === props["under"]);
  return { of: asString(under?.["of"], "model"), on: props["on"], tone: props["tone"] };
};

/** Only mappings whose target needs different props are declared; the rest reuse the original props. */
const FALLBACK_PROPS: Readonly<Record<string, PropsMap>> = {
  "area>curve": AREA_TO_CURVE,
  "timeline>table": timelineTable,
  "annotated-text>table": annotatedTextTable,
  "argument-map>table": argumentMapTable,
  "bar>table": barTable,
  "matrix-heat>table": matrixHeatTable,
  "scatter>table": scatterTable,
  "tree>graph-nodes": toGraphNodes,
  "vector>segment": toSegment,
  "graph-nodes>table": graphNodesTable,
  "parts-map>table": partsMapTable,
  "assembly>table": assemblyTable,
  "state-machine>graph-nodes": stateMachineToGraph,
  "code>text-frame": codeText,
  "sandbox>text-frame": sandboxText,
  "stage>text-frame": sandboxText,
  "space3d>table": space3dTable,
  "illustration>table": illustrationTable,
  "prediction-overlay>highlight": predictionHighlight,
};

/**
 * Local ladder entries (degradation = fewer primitives, then text). The contract says `tree` for argument-map, which has
 * no renderer, so it lands on the table.
 */
const LOCAL_DEGRADES_TO: Readonly<Record<string, string>> = {
  "argument-map": "table",
};

export interface Fallback {
  readonly to: string;
  readonly def: PrimitiveDef;
  readonly props: Props;
}

/** The type a failed primitive degrades to, from the local table or the catalog. O(1). */
function targetOf(from: string): string | undefined {
  if (Object.hasOwn(LOCAL_DEGRADES_TO, from)) return LOCAL_DEGRADES_TO[from];
  const meta: unknown = Object.hasOwn(PRIMITIVES, from)
    ? PRIMITIVES[from as keyof typeof PRIMITIVES]
    : undefined;
  const to = isRecord(meta) ? meta["degradesTo"] : undefined;
  return typeof to === "string" ? to : undefined;
}

/** A primitive type followed by every type its failure could land on, in ladder order. Stops at a repeat. O(chain). */
export function degradationChain(type: string): string[] {
  const chain: string[] = [];
  for (
    let to: string | undefined = type;
    to !== undefined && !chain.includes(to);
    to = targetOf(to)
  )
    chain.push(to);
  return chain;
}

/** The `degradesTo` primitive (rung 2 of the ladder), when the renderer map has it. O(1) lookups plus the props mapping. */
export function fallbackFor(
  props: Props,
  ctx: RenderCtx,
  renderers: RendererMap,
): Fallback | undefined {
  const from = asString(props["type"], "");
  const to = targetOf(from);
  if (to === undefined || !Object.hasOwn(renderers, to)) return undefined;
  const def = renderers[to];
  if (!def) return undefined;
  const map = FALLBACK_PROPS[`${from}>${to}`];
  return { to, def, props: { ...(map ? map(props, ctx) : props), type: to, id: props["id"] } };
}
