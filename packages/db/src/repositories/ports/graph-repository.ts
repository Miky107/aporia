export interface LearnerNode {
  readonly id: string;
  readonly threadId: string | null;
  readonly kind: string;
  readonly title: string;
  readonly body: Record<string, unknown>;
  readonly origin: string;
  readonly confidence: number | null;
  readonly sourceEventId: string;
  readonly aiInvocationId: string | null;
  readonly tValid: Date;
  readonly tInvalid: Date | null;
  readonly recordedAt: Date;
}

export interface LearnerEdge {
  readonly id: string;
  readonly kind: string;
  readonly fromId: string;
  readonly toId: string | null;
  readonly toKnId: string | null;
  readonly weight: number | null;
  readonly polarity: string | null;
  readonly depth: number;
}

// Keyset cursor over (recorded_at DESC, id DESC): stable under concurrent inserts, no OFFSET.
export interface NodeCursor {
  readonly recordedAt: Date;
  readonly id: string;
}

export interface NodePage {
  readonly items: LearnerNode[];
  readonly next: NodeCursor | null;
}

export interface NodeQuery {
  readonly kind?: string;
  readonly threadId?: string;
  readonly after?: NodeCursor;
  // 1..100, default 50.
  readonly limit?: number;
}

export interface NeighborQuery {
  readonly nodeId: string;
  // Hops outward from nodeId, 1..3 (default 2).
  readonly depth?: number;
  readonly kinds?: readonly string[];
  // Edges returned, 1..200 (default 100).
  readonly limit?: number;
}

// Read side of graph.nodes / graph.edges. Writes happen only through the event projector.
export interface GraphRepository {
  findNode(learnerId: string, nodeId: string): Promise<LearnerNode | null>;
  // Valid (t_invalid IS NULL) nodes, newest first.
  listNodes(learnerId: string, query?: NodeQuery): Promise<NodePage>;
  // Depth-bounded, cycle-guarded outward traversal over valid learner-to-learner edges.
  neighbors(learnerId: string, query: NeighborQuery): Promise<LearnerEdge[]>;
}
