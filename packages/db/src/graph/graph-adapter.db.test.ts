import { randomUUID } from "node:crypto";
import { createMemoryGraph } from "@aporia/graph/memory";
import { PlannerExcerptSchema } from "@aporia/core/generated";
import {
  createProgressionQuery,
  createProjectionRunner,
  type ProjectableEvent,
  type ProjectionRunner,
} from "@aporia/graph";
import { expect, it } from "vitest";
import { noopCipher } from "../crypto/index";
import { withLearnerScope } from "../repositories/_shared/scope";
import { knowledgeEdges } from "../schema/knowledge/knowledge_edges";
import { knowledgeNodes } from "../schema/knowledge/knowledge_nodes";
import { seedCurriculum, startBoundSession } from "../testing/curriculum";
import { describeWithDatabase, type TestDatabase } from "../testing/describe-with-database";
import { newOrderedTestUlid, seedLearner } from "../testing/fixtures";
import {
  createDrizzleGraphReader,
  createDrizzleGraphWriter,
  createGraphProjectionStore,
} from "./index";

interface Fixture {
  readonly learnerId: string;
  readonly kns: readonly string[];
  readonly contractId: string;
  readonly threadId: string;
  readonly sessionId: string;
}

async function setup(database: TestDatabase): Promise<Fixture> {
  const { admin, repos } = database;
  const learnerId = await seedLearner(admin);
  const { kns, contractId } = await seedCurriculum(admin, learnerId, 3, [
    [1, 0],
    [2, 1],
  ]);
  const { threadId, sessionId } = await startBoundSession(repos, learnerId, contractId);
  return { learnerId, kns, contractId, threadId, sessionId };
}

// Appends a neutral event (no db projector handles it, so the graph runner is the only writer) and returns its projectable form.
interface EventSpec {
  readonly type: string;
  readonly payload: Record<string, unknown>;
  readonly at: Date;
}

async function appendEvent(
  database: TestDatabase,
  fx: Fixture,
  { type, payload, at }: EventSpec,
): Promise<ProjectableEvent> {
  const id = newOrderedTestUlid();
  await database.repos.events.append(fx.learnerId, {
    id,
    sessionId: fx.sessionId,
    type: "turn.user",
    payload: { text: "x" },
    causationId: null,
  });
  return {
    id,
    learnerId: fx.learnerId,
    threadId: fx.threadId,
    sessionId: fx.sessionId,
    ts: at,
    type,
    payload,
  };
}

function inScope<T>(
  database: TestDatabase,
  fx: Fixture,
  work: (
    tx: Parameters<typeof createDrizzleGraphReader>[0],
    runner: ProjectionRunner,
  ) => Promise<T>,
): Promise<T> {
  return withLearnerScope(database.app.db, fx.learnerId, (tx) =>
    work(
      tx,
      createProjectionRunner({
        store: createGraphProjectionStore(tx),
        writer: createDrizzleGraphWriter(tx, noopCipher),
      }),
    ),
  );
}

const evidence = (knId: string, at: Date, extra: Record<string, unknown> = {}): EventSpec => ({
  type: "evidence.recorded",
  payload: {
    knIds: [knId],
    kind: "solve",
    outcome: "consistent",
    weight: 1,
    confidence: 1,
    helpLevel: 0,
    ...extra,
  },
  at,
});

async function projectsExcerpt(database: TestDatabase): Promise<void> {
  const fx = await setup(database);
  const [root, middle, leaf] = fx.kns as [string, string, string];
  const day = 86_400_000;
  const t0 = new Date(Date.now() - 2 * day);
  const first = await appendEvent(database, fx, evidence(root, t0));
  const second = await appendEvent(
    database,
    fx,
    evidence(root, new Date(t0.getTime() + 1000), { kind: "interpret" }),
  );

  const excerpt = await inScope(database, fx, async (tx, runner) => {
    await runner.project(first);
    await runner.project(second);
    return createProgressionQuery(createDrizzleGraphReader(tx)).excerpt({
      learnerId: fx.learnerId,
      threadId: fx.threadId,
      contractId: fx.contractId,
      now: new Date(),
      stuckOn: leaf,
    });
  });

  expect(PlannerExcerptSchema.safeParse(excerpt).success).toBe(true);
  const frontier = excerpt.frontier.map((row) => row.knId);
  expect(frontier).toContain(middle);
  expect(frontier).not.toContain(leaf);
  expect(excerpt.recentEvidence).toHaveLength(2);
  expect(excerpt.stuck?.knId).toBe(leaf);
  expect([...excerpt.prereqChain].sort()).toEqual([root, middle].sort());
}

function memoryChain(fx: Fixture): Parameters<typeof createMemoryGraph>[0] {
  const [root, middle, leaf] = fx.kns as [string, string, string];
  return {
    contractOf: () => fx.contractId,
    curriculum: {
      titles: new Map(),
      closure: [
        { descendant: middle, ancestor: root, depth: 1 },
        { descendant: leaf, ancestor: middle, depth: 1 },
        { descendant: leaf, ancestor: root, depth: 2 },
      ],
      scopes: new Map([
        [
          fx.contractId,
          new Map(
            fx.kns.map((knId, index) => [
              knId,
              { authorOrder: index, mandatory: index === 0, unlocks: 2 - index },
            ]),
          ),
        ],
      ]),
      misconceptions: [],
    },
  };
}

async function matchesMemory(database: TestDatabase): Promise<void> {
  const fx = await setup(database);
  const [root, middle] = fx.kns as [string, string, string];
  const memory = createMemoryGraph(memoryChain(fx));
  const events = [
    await appendEvent(database, fx, evidence(root, new Date("2026-01-01T00:00:00Z"))),
    await appendEvent(
      database,
      fx,
      evidence(root, new Date("2026-01-02T00:00:00Z"), { kind: "justify" }),
    ),
    await appendEvent(
      database,
      fx,
      evidence(middle, new Date("2026-01-03T00:00:00Z"), { outcome: "partial" }),
    ),
  ];
  for (const event of events) {
    await memory.runner.project(event);
  }
  const rows = await inScope(database, fx, async (tx, runner) => {
    for (const event of events) {
      await runner.project(event);
    }
    return createDrizzleGraphReader(tx).mastery(fx.learnerId, [root, middle]);
  });
  const fromMemory = await memory.reader.mastery(fx.learnerId, [root, middle]);
  const pick = (list: readonly { knId: string; state: string; alpha: number; beta: number }[]) =>
    list
      .map(({ knId, state, alpha, beta }) => ({
        knId,
        state,
        alpha: Math.round(alpha * 1e4),
        beta: Math.round(beta * 1e4),
      }))
      .sort((a, b) => a.knId.localeCompare(b.knId));
  expect(pick(rows)).toEqual(pick(fromMemory));
  const dbFrontier = await inScope(database, fx, (tx) =>
    createDrizzleGraphReader(tx).frontier(fx.learnerId, fx.contractId, 5),
  );
  const memFrontier = await memory.reader.frontier(fx.learnerId, fx.contractId, 5);
  expect(dbFrontier.map((row) => row.knId)).toEqual(memFrontier.map((row) => row.knId));
}

async function repairsMisconception(database: TestDatabase): Promise<void> {
  const fx = await setup(database);
  const [root] = fx.kns as [string];
  const misc = await database.admin.db
    .insert(knowledgeNodes)
    .values({ type: "misconception", title: `m-${randomUUID().slice(0, 4)}` })
    .returning({ id: knowledgeNodes.id });
  const fix = await database.admin.db
    .insert(knowledgeNodes)
    .values({ type: "question", title: "fix" })
    .returning({ id: knowledgeNodes.id });
  const miscId = misc[0]?.id ?? "";
  await database.admin.db.insert(knowledgeEdges).values([
    { fromId: miscId, toId: root, type: "misconception_of" },
    { fromId: miscId, toId: fix[0]?.id ?? "", type: "repaired_by" },
  ]);
  const at = (n: number): Date => new Date(Date.UTC(2026, 1, n));
  const detect = await appendEvent(database, fx, {
    type: "misconception.detected",
    payload: { misconceptionId: miscId, conceptId: root, confidence: 0.9 },
    at: at(1),
  });
  const graph = await appendEvent(database, fx, evidence(root, at(2), { representation: "graph" }));
  const table = await appendEvent(database, fx, evidence(root, at(3), { representation: "table" }));

  const [open, repaired, whileOpen] = await inScope(database, fx, async (tx, runner) => {
    const reader = createDrizzleGraphReader(tx);
    await runner.project(detect);
    const afterDetect = await reader.openMisconceptions(fx.learnerId, 3);
    await runner.project(graph);
    const afterOne = await reader.openMisconceptions(fx.learnerId, 3);
    await runner.project(table);
    return [afterDetect, await reader.openMisconceptions(fx.learnerId, 3), afterOne] as const;
  });

  expect(open).toEqual([
    { misconceptionId: miscId, conceptId: root, confidence: 0.9, repairedBy: [fix[0]?.id] },
  ]);
  expect(whileOpen).toHaveLength(1);
  expect(repaired).toEqual([]);
}

async function isIdempotent(database: TestDatabase): Promise<void> {
  const fx = await setup(database);
  const event = await appendEvent(database, fx, evidence(fx.kns[0] ?? "", new Date()));
  const nodes = await inScope(database, fx, async (tx, runner) => {
    await runner.project(event);
    await runner.project(event);
    return createDrizzleGraphReader(tx).mastery(fx.learnerId, [fx.kns[0] ?? ""]);
  });
  expect(nodes).toHaveLength(1);
}

describeWithDatabase("graph adapter (PostgreSQL)", (db) => {
  it("projects evidence and serves a schema-valid excerpt from bounded queries", () =>
    projectsExcerpt(db()));
  it("matches the in-memory reference adapter on mastery and frontier", () => matchesMemory(db()));
  it("opens a hold from a detection and repairs it after two distinct representations", () =>
    repairsMisconception(db()));
  it("is idempotent when the same event is projected twice", () => isIdempotent(db()));
});
