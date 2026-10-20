import { formatNumber } from "../../format/number.js";
import type { Lang } from "../../i18n/lang.js";
import { messagesOf } from "../../i18n/messages.js";
import { asString, isFiniteNumber, isRecord, type Props } from "../../props/read.js";
import { claimById, listOf } from "../shared/list-source.js";
import { layerGraph, type Layering } from "../shared/layered.js";
import type { RenderCtx } from "../types.js";

export type Polarity = "+" | "-";

export interface CausalNode {
  readonly id: string;
  readonly label: string;
}

export interface CausalEdge {
  readonly from: string;
  readonly to: string;
  readonly polarity: Polarity;
  /** 0..1, 0.5 when not declared. */
  readonly strength: number;
  readonly delay: string;
}

export interface CausalGraph {
  readonly nodes: readonly CausalNode[];
  readonly edges: readonly CausalEdge[];
  readonly layering: Layering;
}

const NEGATIVE = new Set(["-", "−", "neg", "negative", "negativo"]);
const idOf = (value: unknown): string => (typeof value === "string" ? value : "");

const polarityOf = (raw: Props): Polarity => (NEGATIVE.has(asString(raw["polarity"], "+").toLowerCase()) ? "-" : "+");

const delayOf = (value: unknown, lang: Lang): string =>
  isFiniteNumber(value) ? formatNumber(value, lang) : typeof value === "string" ? value : "";

function edgeOf(raw: Props, lang: Lang): CausalEdge {
  const strength = isFiniteNumber(raw["strength"]) ? Math.min(Math.max(raw["strength"], 0), 1) : 0.5;
  return { from: idOf(raw["from"]), to: idOf(raw["to"]), polarity: polarityOf(raw), strength, delay: delayOf(raw["delay"], lang) };
}

function nodeOf(raw: Props, ctx: RenderCtx): CausalNode {
  const id = idOf(raw["id"]);
  const label = asString(raw["label"], asString(raw["text"], asString(claimById(raw["claim"], ctx)?.text, id)));
  return { id, label };
}

/** O(V+E) Nodes (`nodes`, else `events`, else the link endpoints), links and layering of the causal chain. */
export function buildCausal(props: Props, ctx: RenderCtx): CausalGraph {
  const declared = listOf(props, "nodes", ctx).filter(isRecord);
  const items = declared.length > 0 ? declared : listOf(props, "events", ctx).filter(isRecord);
  const links = listOf(props, "links", ctx).filter(isRecord).map((raw) => edgeOf(raw, ctx.lang)).filter((e) => e.from !== "" && e.to !== "");
  const byId = new Map<string, CausalNode>();
  for (const n of items.map((i) => nodeOf(i, ctx))) if (n.id !== "" && !byId.has(n.id)) byId.set(n.id, n);
  for (const e of links) for (const id of [e.from, e.to]) if (!byId.has(id)) byId.set(id, { id, label: id });
  const nodes = [...byId.values()];
  const layering = layerGraph(nodes.map((n) => n.id), links.map((e) => [e.from, e.to] as const));
  return { nodes, edges: links, layering };
}

/** O(1) Text on an arrow: sign, strength percentage and optional delay; never colour alone. */
export const edgeLabel = (e: CausalEdge, lang: Lang): string =>
  `${e.polarity === "+" ? "+" : "−"} ${String(Math.round(e.strength * 100))}%${e.delay === "" ? "" : ` · ${messagesOf(lang).delayLabel} ${e.delay}`}`;
