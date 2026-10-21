import { randomUUID } from "node:crypto";
import {
  type AporiaClient,
  createRepositories,
  EMBEDDING_DIMENSIONS,
  learnerConceptLinks,
  learnerNodes,
  learners,
  type Repositories,
} from "@aporia/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestFieldCipher } from "./testing/cipher.js";
import type { ConceptLinkStore } from "../../ports/concept-links.js";
import { createDbConceptLinkStore } from "./concept-links.js";
import { createDirectory, type Directory } from "./directory.js";
import {
  isDockerAvailable,
  SKIP_REASON,
  startTestDatabase,
  type TestDatabase,
} from "./testing/postgres.js";

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 60_000;
const BASE_TIME = Date.UTC(2026, 9, 20, 9, 0, 0);
const MINUTE = 60_000;

type NewNode = typeof learnerNodes.$inferInsert;
type NewLink = typeof learnerConceptLinks.$inferInsert;

interface Source {
  readonly eventId: string;
  readonly sessionId: string;
  readonly threadId: string;
}

interface Ctx {
  readonly database: TestDatabase;
  readonly repos: Repositories;
  readonly store: ConceptLinkStore;
  readonly directory: Directory;
}

// Random ULID-shaped id ("01" + 24 hex digits), the form packages/db's fixtures use for events.
function newUlid(): string {
  return `01${randomUUID().replace(/-/g, "").slice(0, 24).toUpperCase()}`;
}

// A thread, a session and one user turn: the source event that every node and link below points at.
async function sourceOf(repos: Repositories, learnerId: string): Promise<Source> {
  const thread = await repos.threads.create(learnerId, {
    title: "Concept links",
    mode: "learn",
    contractId: null,
    experimentArm: null,
  });
  const session = await repos.sessions.start(learnerId, {
    threadId: thread.id,
    projectId: null,
    contractId: null,
    mode: "learn",
    autonomy: null,
  });
  const eventId = newUlid();
  const record = await repos.events.append(learnerId, {
    id: eventId,
    sessionId: session.id,
    type: "turn.user",
    payload: { text: "hola" },
    causationId: null,
  });
  if (record === null) throw new Error(`event ${eventId} already exists`);
  return { eventId, sessionId: session.id, threadId: thread.id };
}

async function seedLearner(admin: AporiaClient): Promise<string> {
  const rows = await admin.db
    .insert(learners)
    .values({ userId: randomUUID() })
    .returning({ id: learners.id });
  const row = rows[0];
  if (row === undefined) throw new Error("learner was not inserted");
  return row.id;
}

interface Seeder {
  concept(key: string, overrides?: Partial<NewNode>): Promise<string>;
  link(pair: readonly [string, string], overrides?: Partial<NewLink>): Promise<string>;
}

// Admin writes bypass RLS; the store under test reads through the RLS-subject login role.
function seederFor(admin: AporiaClient, learnerId: string, source: Source): Seeder {
  return {
    concept: async (key, overrides = {}) => {
      const id = randomUUID();
      const row: NewNode = {
        id,
        learnerId,
        kind: "concept",
        title: key,
        origin: "system",
        canonicalKey: key,
        sourceEventId: source.eventId,
        threadId: source.threadId,
        ...overrides,
      };
      await admin.db.insert(learnerNodes).values(row);
      return id;
    },
    link: async ([nodeAId, nodeBId], overrides = {}) => {
      const id = randomUUID();
      await admin.db.insert(learnerConceptLinks).values({
        id,
        learnerId,
        nodeAId,
        nodeBId,
        relation: "prerequisite",
        mapping: null,
        status: "suggested",
        score: 0.9,
        origin: "system",
        suggestedEventId: source.eventId,
        ...overrides,
      });
      return id;
    },
  };
}

// A vector with `lead` in the first dimension and zeros elsewhere; pgvector stores these values exactly.
function vectorOf(lead: number): number[] {
  return Array.from({ length: EMBEDDING_DIMENSIONS }, (_, index) => (index === 0 ? lead : 0));
}

const at = (minute: number): Date => new Date(BASE_TIME + minute * MINUTE);

async function pagesOwnerLinks({ database, repos, store, directory }: Ctx): Promise<void> {
  const owner = await seedLearner(database.admin);
  const stranger = await seedLearner(database.admin);
  const source = await sourceOf(repos, owner);
  const seed = seederFor(database.admin, owner, source);
  const alfa = await seed.concept("alfa");
  const beta = await seed.concept("beta");
  const gamma = await seed.concept("gamma");
  const oldest = await seed.link([alfa, beta], { recordedAt: at(1) });
  const middle = await seed.link([alfa, gamma], { recordedAt: at(2) });
  const newest = await seed.link([beta, gamma], { recordedAt: at(3), status: "rejected" });
  const strangerSource = await sourceOf(repos, stranger);
  const strangerSeed = seederFor(database.admin, stranger, strangerSource);
  await strangerSeed.link(
    [await strangerSeed.concept("ajena-a"), await strangerSeed.concept("ajena-b")],
    {
      recordedAt: at(4),
    },
  );

  const page1 = await store.listLinks(owner, null, { cursor: null, limit: 2 });
  expect(page1.items.map((link) => link.id)).toEqual([newest, middle]);
  expect(page1.items[0]).toMatchObject({ fromTitle: "beta", toTitle: "gamma" });
  expect(page1.nextCursor).not.toBeNull();
  const page2 = await store.listLinks(owner, null, { cursor: page1.nextCursor, limit: 2 });
  expect(page2.items.map((link) => link.id)).toEqual([oldest]);
  expect(page2.nextCursor).toBeNull();

  const rejected = await store.listLinks(owner, "rejected", { cursor: null, limit: 10 });
  expect(rejected.items.map((link) => link.id)).toEqual([newest]);
  // The read records each link's session, so a later decision can find its owner after a restart.
  expect(directory.sessionOwner(source.sessionId)).toBe(owner);
}

async function returnsOneOwnerLink({ database, repos, store }: Ctx): Promise<void> {
  const owner = await seedLearner(database.admin);
  const stranger = await seedLearner(database.admin);
  const source = await sourceOf(repos, owner);
  const seed = seederFor(database.admin, owner, source);
  const linkId = await seed.link([await seed.concept("izquierda"), await seed.concept("derecha")]);
  const strangerSource = await sourceOf(repos, stranger);
  const strangerSeed = seederFor(database.admin, stranger, strangerSource);
  const strangerLink = await strangerSeed.link([
    await strangerSeed.concept("ajena-a"),
    await strangerSeed.concept("ajena-b"),
  ]);

  expect(await store.getLink(owner, linkId)).toMatchObject({
    id: linkId,
    sessionId: source.sessionId,
    relation: "prerequisite",
    status: "suggested",
    fromTitle: "izquierda",
    toTitle: "derecha",
  });
  expect(await store.getLink(stranger, linkId)).toBeNull();
  expect(await store.getLink(owner, strangerLink)).toBeNull();
  expect(await store.getLink(owner, "no-es-uuid")).toBeNull();
}

// A link belongs to the thread of the event that suggested it, so the filter follows the suggesting event, not the session.
async function filtersByThread({ database, repos, store }: Ctx): Promise<void> {
  const owner = await seedLearner(database.admin);
  const first = await sourceOf(repos, owner);
  const second = await sourceOf(repos, owner);
  const seed = seederFor(database.admin, owner, first);
  const alfa = await seed.concept("alfa");
  const beta = await seed.concept("beta");
  const gamma = await seed.concept("gamma");
  const inFirst = await seed.link([alfa, beta], {
    recordedAt: at(1),
    suggestedEventId: first.eventId,
  });
  const inSecond = await seed.link([alfa, gamma], {
    recordedAt: at(2),
    suggestedEventId: second.eventId,
  });

  const listed = async (threadId?: string): Promise<string[]> =>
    (await store.listLinks(owner, null, { cursor: null, limit: 10 }, threadId)).items.map(
      (link) => link.id,
    );
  expect(await listed(first.threadId)).toEqual([inFirst]);
  expect(await listed(second.threadId)).toEqual([inSecond]);
  expect(await listed()).toEqual([inSecond, inFirst]);
  expect(await listed(randomUUID())).toEqual([]);
}

async function searchesTitles({ database, repos, store }: Ctx): Promise<void> {
  const owner = await seedLearner(database.admin);
  const stranger = await seedLearner(database.admin);
  const source = await sourceOf(repos, owner);
  const seed = seederFor(database.admin, owner, source);
  await seed.concept("derivada", { title: "Derivada" });
  await seed.concept("derivada-parcial", { title: "Derivada parcial" });
  await seed.concept("derivada-antigua", { title: "Derivada antigua", tInvalid: new Date() });
  await seed.concept("logrado", { title: "100% logrado" });
  const strangerSource = await sourceOf(repos, stranger);
  await seederFor(database.admin, stranger, strangerSource).concept("derivada-ajena", {
    title: "Derivada ajena",
  });

  const titles = async (query: string, limit = 10): Promise<string[]> =>
    (await store.searchConcepts(owner, query, limit)).map((hit) => hit.title);
  expect(await titles("DERIVADA")).toEqual(["Derivada", "Derivada parcial"]);
  expect(await titles("derivada", 1)).toEqual(["Derivada"]);
  // Wildcards in the query are escaped: "%" finds the literal percent sign, not every title.
  expect(await titles("%")).toEqual(["100% logrado"]);
  expect(await titles("_")).toEqual([]);
}

async function readsEmbeddings({ database, repos, store }: Ctx): Promise<void> {
  const owner = await seedLearner(database.admin);
  const stranger = await seedLearner(database.admin);
  const source = await sourceOf(repos, owner);
  const seed = seederFor(database.admin, owner, source);
  const anchor = await seed.concept("ancla", { embedding: vectorOf(1) });
  const candidate = await seed.concept("candidato", { embedding: vectorOf(0.5) });
  const unembedded = await seed.concept("sin-vector");
  const retired = await seed.concept("retirado", {
    embedding: vectorOf(0.25),
    tInvalid: new Date(),
  });
  const strangerSource = await sourceOf(repos, stranger);
  await seederFor(database.admin, stranger, strangerSource).concept("ajeno", {
    embedding: vectorOf(0.75),
  });

  expect(await store.conceptEmbedding(owner, anchor)).toEqual({
    conceptId: anchor,
    threadIds: [source.threadId],
    vector: vectorOf(1),
  });
  expect(await store.conceptEmbedding(owner, unembedded)).toBeNull();
  expect(await store.conceptEmbedding(owner, retired)).toBeNull();
  // Excludes the anchor itself, the unembedded and retired concepts, and the other learner's concept.
  expect(await store.candidateEmbeddings(owner, anchor)).toEqual([
    { conceptId: candidate, threadIds: [source.threadId], vector: vectorOf(0.5) },
  ]);
}

async function listsLinkedConcepts({ database, repos, store }: Ctx): Promise<void> {
  const owner = await seedLearner(database.admin);
  const source = await sourceOf(repos, owner);
  const seed = seederFor(database.admin, owner, source);
  const hub = await seed.concept("eje");
  const left = await seed.concept("izquierda");
  const right = await seed.concept("derecha");
  const far = await seed.concept("lejos");
  await seed.link([left, hub]);
  await seed.link([hub, right]);
  await seed.link([left, far]);

  expect([...(await store.linkedConceptIds(owner, hub))].sort()).toEqual([left, right].sort());
  expect(await store.linkedConceptIds(owner, far)).toEqual([left]);
  expect(await store.linkedConceptIds(owner, "no-es-uuid")).toEqual([]);
}

describe.skipIf(!isDockerAvailable())(
  `concept links store (PostgreSQL) ${isDockerAvailable() ? "" : `[${SKIP_REASON}]`}`,
  () => {
    let ctx: Ctx | undefined;

    beforeAll(async () => {
      const database = await startTestDatabase();
      const directory = createDirectory();
      ctx = {
        database,
        repos: createRepositories(database.app.db, { cipher: createTestFieldCipher() }),
        directory,
        store: createDbConceptLinkStore({ db: database.app.db, directory }),
      };
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await ctx?.database.stop();
    }, TEST_TIMEOUT);

    // Each test gets a fresh context; the callback runs only after beforeAll has set it.
    const context = (): Ctx => {
      if (ctx === undefined) throw new Error("the test database is not started");
      return ctx;
    };

    it(
      "pages one owner's links newest first and filters them by status",
      () => pagesOwnerLinks(context()),
      TEST_TIMEOUT,
    );
    it(
      "returns one owner's link, and nothing for another learner or a malformed id",
      () => returnsOneOwnerLink(context()),
      TEST_TIMEOUT,
    );
    it(
      "filters the links by the thread of their suggesting event",
      () => filtersByThread(context()),
      TEST_TIMEOUT,
    );
    it(
      "searches current concept titles case-insensitively, literally, and for one owner only",
      () => searchesTitles(context()),
      TEST_TIMEOUT,
    );
    it(
      "reads a current concept's embedding and the other embedded candidates of its owner",
      () => readsEmbeddings(context()),
      TEST_TIMEOUT,
    );
    it(
      "lists the other end of every link touching a concept, whichever column holds it",
      () => listsLinkedConcepts(context()),
      TEST_TIMEOUT,
    );
  },
);
