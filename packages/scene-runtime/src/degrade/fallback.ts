import { PRIMITIVES } from "../catalog/index.js";
import type { PrimitiveDef, RendererMap } from "../primitives/types.js";
import { asString, isRecord, type Props } from "../props/read.js";

/** Props the degraded form needs, derived from the failed primitive's props. */
type PropsMap = (props: Props, all: readonly Props[]) => Props;

const AREA_TO_CURVE: PropsMap = (props, all) => {
  const under = all.find((p) => p["id"] === props["under"]);
  return { of: asString(under?.["of"], "model"), on: props["on"], tone: props["tone"] };
};

/** Only mappings whose target needs different props are declared; the rest reuse the original props. */
const FALLBACK_PROPS: Readonly<Record<string, PropsMap>> = { "area>curve": AREA_TO_CURVE };

export interface Fallback {
  readonly to: string;
  readonly def: PrimitiveDef;
  readonly props: Props;
}

/** The `degradesTo` primitive of the catalog (rung 2 of the ladder), when the renderer map has it. */
export function fallbackFor(props: Props, all: readonly Props[], renderers: RendererMap): Fallback | undefined {
  const from = asString(props["type"], "");
  const meta: unknown = Object.hasOwn(PRIMITIVES, from) ? PRIMITIVES[from as keyof typeof PRIMITIVES] : undefined;
  const to = isRecord(meta) ? meta["degradesTo"] : undefined;
  if (typeof to !== "string" || !Object.hasOwn(renderers, to)) return undefined;
  const def = renderers[to];
  if (!def) return undefined;
  const map = FALLBACK_PROPS[`${from}>${to}`];
  return { to, def, props: { ...(map ? map(props, all) : props), type: to, id: props["id"] } };
}
