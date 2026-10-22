import { asString, isRecord, type Props } from "../../props/read.js";
import { layerGraph, type Layering } from "../shared/layered.js";

export const ROLES = ["claim", "ground", "warrant", "rebuttal"] as const;
export type Role = (typeof ROLES)[number];
export const EDGE_KINDS = ["support", "rebut"] as const;
export type EdgeKind = (typeof EDGE_KINDS)[number];

export interface MapNode {
  readonly id: string;
  /** Empty when the spec leaves the piece unwritten: it is drawn as an open slot. */
  readonly text: string;
  readonly role: Role;
  readonly hidden: boolean;
}

export interface MapEdge {
  readonly from: string;
  readonly to: string;
  readonly kind: EdgeKind;
}

export interface ArgGraph {
  readonly nodes: readonly MapNode[];
  readonly edges: readonly MapEdge[];
  readonly layering: Layering;
}

const idOf = (value: unknown): string => (typeof value === "string" ? value : "");
const idsOf = (value: unknown): string[] =>
  Array.isArray(value) ? (value as unknown[]).map(idOf) : [];
const recordsOf = (value: unknown): Props[] =>
  Array.isArray(value) ? (value as unknown[]).filter(isRecord) : [];

const nodeOf = (raw: Props, role: Role, hidden: ReadonlySet<string>): MapNode => {
  const id = idOf(raw["id"]);
  return { id, text: asString(raw["text"], "").trim(), role, hidden: hidden.has(id) };
};

const edgeOf = (from: string, to: string, kind: EdgeKind): MapEdge => ({ from, to, kind });

const uniqueNodes = (nodes: readonly MapNode[]): MapNode[] => {
  const seen = new Set<string>();
  return nodes.filter((n) => n.id !== "" && !seen.has(n.id) && seen.add(n.id));
};

/**
 * The contract's Toulmin form: `claim`, `grounds`, `warrants` (each linking grounds to the claim) and `rebuttals`
 * (each against a node). A ground that no warrant links supports the claim directly. A warrant that lists the claim
 * among its links only backs the claim, so the claim never points back at its own warrant.
 */
function fromToulmin(
  props: Props,
  hidden: ReadonlySet<string>,
): { nodes: MapNode[]; edges: MapEdge[] } {
  const claim = isRecord(props["claim"]) ? [nodeOf(props["claim"], "claim", hidden)] : [];
  const target = claim[0]?.id ?? "";
  const grounds = recordsOf(props["grounds"]);
  const warrants = recordsOf(props["warrants"]);
  const rebuttals = recordsOf(props["rebuttals"]);
  const nodes = uniqueNodes([
    ...claim,
    ...grounds.map((g) => nodeOf(g, "ground", hidden)),
    ...warrants.map((w) => nodeOf(w, "warrant", hidden)),
    ...rebuttals.map((r) => nodeOf(r, "rebuttal", hidden)),
  ]);
  const linked = new Set(warrants.flatMap((w) => idsOf(w["links"])));
  const edges: MapEdge[] = [
    ...grounds
      .map((g) => idOf(g["id"]))
      .filter((id) => !linked.has(id))
      .map((id) => edgeOf(id, target, "support")),
    ...warrants.flatMap((w) => {
      const warrant = idOf(w["id"]);
      const from = idsOf(w["links"]).filter((g) => g !== target);
      return [
        ...from.map((g) => edgeOf(g, warrant, "support")),
        edgeOf(warrant, target, "support"),
      ];
    }),
    ...rebuttals.map((r) => edgeOf(idOf(r["id"]), asString(r["against"], target), "rebut")),
  ];
  const known = new Set(nodes.map((n) => n.id));
  return { nodes, edges: edges.filter((e) => known.has(e.from) && known.has(e.to)) };
}

/** O(V+E) Nodes, edges and layering of the map, from the Toulmin props of the contract. */
export function buildGraph(props: Props): ArgGraph {
  const { nodes, edges } = fromToulmin(props, new Set(idsOf(props["hidden"])));
  const layering = layerGraph(
    nodes.map((n) => n.id),
    edges.map((e) => [e.from, e.to] as const),
  );
  return { nodes, edges, layering };
}

/** O(V+E) Ground nodes with no warrant node next to them. */
export function unsupportedGrounds(graph: ArgGraph): MapNode[] {
  const roles = new Map(graph.nodes.map((n) => [n.id, n.role]));
  const warranted = new Set<string>();
  for (const e of graph.edges) {
    if (roles.get(e.to) === "warrant") warranted.add(e.from);
    if (roles.get(e.from) === "warrant") warranted.add(e.to);
  }
  return graph.nodes.filter((n) => n.role === "ground" && !warranted.has(n.id));
}
