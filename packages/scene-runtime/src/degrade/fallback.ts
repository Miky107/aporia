import { PRIMITIVES } from "../catalog/index.js";
import { tableFallback as annotatedTextTable } from "../primitives/annotated-text/degrade.js";
import { tableFallback as argumentMapTable } from "../primitives/argument-map/degrade.js";
import { tableFallback as causalLinkTable } from "../primitives/causal-link/degrade.js";
import { tableFallback as citationStripTable } from "../primitives/citation-strip/degrade.js";
import { tableFallback as timelineTable } from "../primitives/timeline/degrade.js";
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
  "citation-strip>table": citationStripTable,
  "causal-link>table": causalLinkTable,
};

/**
 * Local ladder entries (degradation = fewer primitives, then text). The contract says `tree` for argument-map, which has
 * no renderer, so it lands on the table; citation-strip and causal-link are not in the contract yet.
 * TODO(R-11 §7): drop the entries the contracts agent covers.
 */
const LOCAL_DEGRADES_TO: Readonly<Record<string, string>> = {
  "argument-map": "table",
  "citation-strip": "table",
  "causal-link": "table",
};

export interface Fallback {
  readonly to: string;
  readonly def: PrimitiveDef;
  readonly props: Props;
}

function targetOf(from: string): unknown {
  if (Object.hasOwn(LOCAL_DEGRADES_TO, from)) return LOCAL_DEGRADES_TO[from];
  const meta: unknown = Object.hasOwn(PRIMITIVES, from) ? PRIMITIVES[from as keyof typeof PRIMITIVES] : undefined;
  return isRecord(meta) ? meta["degradesTo"] : undefined;
}

/** The `degradesTo` primitive (rung 2 of the ladder), when the renderer map has it. O(1) lookups plus the props mapping. */
export function fallbackFor(props: Props, ctx: RenderCtx, renderers: RendererMap): Fallback | undefined {
  const from = asString(props["type"], "");
  const to = targetOf(from);
  if (typeof to !== "string" || !Object.hasOwn(renderers, to)) return undefined;
  const def = renderers[to];
  if (!def) return undefined;
  const map = FALLBACK_PROPS[`${from}>${to}`];
  return { to, def, props: { ...(map ? map(props, ctx) : props), type: to, id: props["id"] } };
}
