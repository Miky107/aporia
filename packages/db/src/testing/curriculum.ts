import { randomUUID } from "node:crypto";
import type { AporiaClient } from "../client";
import { createClosurePublisher } from "../repositories/adapters/drizzle/closure-publisher";
import { requireRow } from "../repositories/_shared/rows";
import type { EventRecord } from "../repositories/ports/event-repository";
import type { Repositories } from "../repositories/ports/repositories";
import { knowledgeEdges } from "../schema/knowledge/knowledge_edges";
import { knowledgeNodes } from "../schema/knowledge/knowledge_nodes";
import { learningContracts } from "../schema/learner/learning_contracts";
import { newOrderedTestUlid, startThread } from "./fixtures";

export interface SeededCurriculum {
  readonly contractId: string;
  // Concept ids in the order given to seedCurriculum.
  readonly kns: readonly string[];
}

// Seeds concepts, `prereqs` as [dependent, requirement] index pairs, a contract covering all of them
// in order (the first is mandatory), and publishes closure + scope as the privileged publisher.
export async function seedCurriculum(
  admin: AporiaClient,
  learnerId: string,
  size: number,
  prereqs: readonly (readonly [number, number])[],
): Promise<SeededCurriculum> {
  const nodes = await admin.db
    .insert(knowledgeNodes)
    .values(Array.from({ length: size }, (_, index) => ({ type: "concept", title: `kn-${String(index)}-${randomUUID().slice(0, 4)}` })))
    .returning({ id: knowledgeNodes.id });
  const kns = nodes.map((node) => node.id);
  const at = (index: number): string => kns[index] ?? "";
  if (prereqs.length > 0) {
    await admin.db
      .insert(knowledgeEdges)
      .values(prereqs.map(([dependent, requirement]) => ({ fromId: at(dependent), toId: at(requirement), type: "prerequisite" })));
  }
  const contracts = await admin.db
    .insert(learningContracts)
    .values({ learnerId, objective: "test objective" })
    .returning({ id: learningContracts.id });
  const contractId = requireRow(contracts, "contract").id;
  await createClosurePublisher(admin.db).publish({
    scopes: [{ contractId, entries: kns.map((knId, index) => ({ knId, mandatory: index === 0 })) }],
  });
  return { contractId, kns };
}

export interface ContractSession {
  readonly threadId: string;
  readonly sessionId: string;
}

// Thread plus a session bound to the contract (null = no contract, so no frontier is maintained).
export async function startBoundSession(
  repos: Repositories,
  learnerId: string,
  contractId: string | null,
): Promise<ContractSession> {
  const thread = await startThread(repos, learnerId);
  const session = await repos.sessions.start(learnerId, {
    threadId: thread.id,
    projectId: null,
    contractId,
    mode: "learn",
    autonomy: null,
  });
  return { threadId: thread.id, sessionId: session.id };
}

export interface EvidenceSpec {
  readonly sessionId: string;
  readonly knId: string;
  readonly kind: string;
  readonly outcome?: string;
}

export function recordEvidence(repos: Repositories, learnerId: string, spec: EvidenceSpec): Promise<EventRecord | null> {
  return repos.events.append(learnerId, {
    id: newOrderedTestUlid(),
    sessionId: spec.sessionId,
    type: "evidence.recorded",
    payload: { knIds: [spec.knId], kind: spec.kind, outcome: spec.outcome ?? "consistent", weight: 1, confidence: 1 },
    causationId: null,
  });
}

export function recordOfType(
  repos: Repositories,
  learnerId: string,
  sessionId: string,
  event: { readonly type: string; readonly payload: Record<string, unknown> },
): Promise<EventRecord | null> {
  return repos.events.append(learnerId, { id: newOrderedTestUlid(), sessionId, causationId: null, ...event });
}
