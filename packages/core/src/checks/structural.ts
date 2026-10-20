import type { CheckResult, StructuralKind } from "./types.js";

interface GraphData {
  readonly nodes: readonly { readonly id: string; readonly tokens: readonly number[] }[];
  readonly edges: readonly (readonly [string, string])[];
  readonly tokenCount: number;
}

type Verdict = { readonly ok: boolean; readonly message: string };
type Data = Readonly<Record<string, unknown>> | undefined;
type Rule = (graph: GraphData, data: Data) => Verdict;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const asArray = (value: unknown): readonly unknown[] => (Array.isArray(value) ? (value as unknown[]) : []);

function toNode(raw: unknown): GraphData["nodes"][number] | undefined {
  if (!isRecord(raw) || typeof raw["id"] !== "string") return undefined;
  return { id: raw["id"], tokens: asArray(raw["tokens"]).filter((t): t is number => typeof t === "number") };
}

type Edge = GraphData["edges"][number];

function toEdge(raw: unknown): Edge | undefined {
  if (!isRecord(raw)) return undefined;
  const { from, to } = raw;
  return typeof from === "string" && typeof to === "string" ? [from, to] : undefined;
}

const isEdge = (edge: Edge | undefined): edge is Edge => edge !== undefined;

/** Reads `data.nodes` (`{id, tokens?}`), `data.edges` (`{from, to}`) and `data.tokens` (list or count). */
export function readGraph(data: Readonly<Record<string, unknown>> | undefined): GraphData {
  const tokens = data?.["tokens"];
  return {
    nodes: asArray(data?.["nodes"]).flatMap((n) => toNode(n) ?? []),
    edges: asArray(data?.["edges"]).map(toEdge).filter(isEdge),
    tokenCount: typeof tokens === "number" ? tokens : asArray(tokens).length,
  };
}

function hasCycle(graph: GraphData): boolean {
  const indegree = new Map(graph.nodes.map((n) => [n.id, 0]));
  graph.edges.forEach(([, to]) => indegree.set(to, (indegree.get(to) ?? 0) + 1));
  const queue = [...indegree].filter(([, d]) => d === 0).map(([id]) => id);
  let visited = 0;
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    visited += 1;
    graph.edges.filter(([from]) => from === id).forEach(([, to]) => {
      const left = (indegree.get(to) ?? 0) - 1;
      indegree.set(to, left);
      if (left === 0) queue.push(to);
    });
  }
  return visited < indegree.size;
}

function componentOf(graph: GraphData, start: string): ReadonlySet<string> {
  const seen = new Set([start]);
  const stack = [start];
  for (let id = stack.pop(); id !== undefined; id = stack.pop()) {
    graph.edges.forEach(([a, b]) => {
      const next = a === id ? b : b === id ? a : undefined;
      if (next !== undefined && !seen.has(next)) {
        seen.add(next);
        stack.push(next);
      }
    });
  }
  return seen;
}

type SortKey = number | string;

const isSortKey = (value: unknown): value is SortKey => typeof value === "number" || typeof value === "string";

/** An event sorts by `order` when present, else by `at`. */
const sortKeyOf = (event: unknown): SortKey | undefined => {
  if (!isRecord(event)) return undefined;
  const key = event["order"] ?? event["at"];
  return isSortKey(key) ? key : undefined;
};

/** Index of the first event that breaks the order (missing key, mixed key types or a decrease), if any. */
function firstOutOfOrder(keys: readonly (SortKey | undefined)[]): number | undefined {
  const bad = keys.findIndex((key, i) => {
    const prev = keys[i - 1];
    return key === undefined || (i > 0 && (prev === undefined || typeof prev !== typeof key || prev > key));
  });
  return bad < 0 ? undefined : bad;
}

function orderedRule(_graph: GraphData, data: Data): Verdict {
  const bad = firstOutOfOrder(asArray(data?.["events"]).map(sortKeyOf));
  return bad === undefined
    ? { ok: true, message: "events in order" }
    : { ok: false, message: `events[${String(bad)}] is missing its order/at key or out of order` };
}

const RULES: Readonly<Record<StructuralKind, Rule>> = {
  acyclic: (g) => (hasCycle(g) ? { ok: false, message: "graph has a cycle" } : { ok: true, message: "no cycles" }),
  connected(g) {
    const first = g.nodes[0];
    const reached = first ? componentOf(g, first.id).size : 0;
    const ok = reached === g.nodes.length;
    return { ok, message: ok ? "single component" : `${String(reached)} of ${String(g.nodes.length)} nodes reachable from '${first?.id ?? ""}'` };
  },
  spans_all_tokens(g) {
    const covered = new Set(g.nodes.flatMap((n) => n.tokens));
    const missing = Array.from({ length: g.tokenCount }, (_, i) => i).filter((i) => !covered.has(i));
    return { ok: missing.length === 0, message: missing.length === 0 ? "all tokens covered" : `tokens not covered: ${missing.join(", ")}` };
  },
  ordered: orderedRule,
};

export function checkStructural(
  index: number,
  kind: StructuralKind,
  data: Data,
): CheckResult {
  const verdict = Object.hasOwn(RULES, kind) ? RULES[kind](readGraph(data), data) : { ok: false, message: `unknown structure '${kind}'` };
  return { index, kind: "structural", ok: verdict.ok, message: `${kind}: ${verdict.message}` };
}
