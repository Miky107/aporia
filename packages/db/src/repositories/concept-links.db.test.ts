import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { expect, it } from "vitest";
import type { AporiaClient } from "../client";
import { learnerConceptLinks } from "../schema/graph/concept-links";
import { learnerNodes } from "../schema/graph/nodes";
import { describeWithDatabase } from "../testing/describe-with-database";
import { expectDbError } from "../testing/expect-db-error";
import { recordEvent, seedLearner, startSession, startThread } from "../testing/fixtures";
import { withLearnerScope } from "./_shared/scope";
import type { Repositories } from "./ports/repositories";

type NewLink = typeof learnerConceptLinks.$inferInsert;
type NewNode = typeof learnerNodes.$inferInsert;

// A learner's turn event, the source of every node and link below.
async function seedSourceEvent(repos: Repositories, learnerId: string): Promise<string> {
  const thread = await startThread(repos, learnerId);
  const session = await startSession(repos, learnerId, thread.id);
  return recordEvent(repos, learnerId, session.id);
}

function conceptRow(
  learnerId: string,
  sourceEventId: string,
  canonicalKey: string,
  kind = "concept",
): NewNode {
  return {
    id: randomUUID(),
    learnerId,
    kind,
    title: canonicalKey,
    origin: "system",
    canonicalKey,
    sourceEventId,
  };
}

// Scoped to one learner: the suite shares one container, so other tests' rows must not leak into counts.
function conceptsWithKey(admin: AporiaClient, learnerId: string, canonicalKey: string) {
  return admin.db
    .select()
    .from(learnerNodes)
    .where(and(eq(learnerNodes.learnerId, learnerId), eq(learnerNodes.canonicalKey, canonicalKey)));
}

async function seedConcept(
  admin: AporiaClient,
  learnerId: string,
  sourceEventId: string,
  canonicalKey: string,
): Promise<string> {
  const row = conceptRow(learnerId, sourceEventId, canonicalKey);
  await admin.db.insert(learnerNodes).values(row);
  return row.id;
}

function linkRow(
  learnerId: string,
  [nodeAId, nodeBId]: readonly [string, string],
  sourceEventId: string,
  overrides: Partial<NewLink> = {},
): NewLink {
  return {
    id: randomUUID(),
    learnerId,
    nodeAId,
    nodeBId,
    relation: "prerequisite",
    mapping: null,
    status: "suggested",
    score: 0.9,
    origin: "system",
    suggestedEventId: sourceEventId,
    ...overrides,
  };
}

// Two concepts of one learner, returned in ascending id order so symmetric relations are valid as written.
async function seedPair(
  admin: AporiaClient,
  learnerId: string,
  sourceEventId: string,
): Promise<[string, string]> {
  const first = await seedConcept(admin, learnerId, sourceEventId, "derivada");
  const second = await seedConcept(admin, learnerId, sourceEventId, "limite");
  return first < second ? [first, second] : [second, first];
}

describeWithDatabase("concept identity (PostgreSQL, ADR-036 decision 1)", (database) => {
  it("allows one concept per canonical key per learner", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const source = await seedSourceEvent(repos, learnerId);
    await seedConcept(admin, learnerId, source, "derivada");
    await expectDbError(
      admin.db.insert(learnerNodes).values(conceptRow(learnerId, source, "derivada")),
      /graph_nodes_learner_concept_key_unique/,
    );
  });

  it("allows the same canonical key for two different learners", async () => {
    const { admin, repos } = database();
    const first = await seedLearner(admin);
    const second = await seedLearner(admin);
    await seedConcept(admin, first, await seedSourceEvent(repos, first), "derivada");
    await seedConcept(admin, second, await seedSourceEvent(repos, second), "derivada");
    expect(await conceptsWithKey(admin, first, "derivada")).toHaveLength(1);
    expect(await conceptsWithKey(admin, second, "derivada")).toHaveLength(1);
  });

  it("applies the canonical key uniqueness to concept nodes only", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const source = await seedSourceEvent(repos, learnerId);
    await admin.db
      .insert(learnerNodes)
      .values([
        conceptRow(learnerId, source, "derivada", "moment"),
        conceptRow(learnerId, source, "derivada", "moment"),
      ]);
    expect(await conceptsWithKey(admin, learnerId, "derivada")).toHaveLength(2);
  });
});

describeWithDatabase("concept link shape (PostgreSQL, ADR-036 decision 2)", (database) => {
  it("rejects a self link", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const source = await seedSourceEvent(repos, learnerId);
    const concept = await seedConcept(admin, learnerId, source, "derivada");
    await expectDbError(
      admin.db.insert(learnerConceptLinks).values(linkRow(learnerId, [concept, concept], source)),
      /graph_concept_links_distinct_nodes_check/,
    );
  });

  it("rejects a symmetric relation stored in the wrong node order", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const source = await seedSourceEvent(repos, learnerId);
    const [low, high] = await seedPair(admin, learnerId, source);
    await expectDbError(
      admin.db
        .insert(learnerConceptLinks)
        .values(linkRow(learnerId, [high, low], source, { relation: "same_concept" })),
      /graph_concept_links_symmetric_order_check/,
    );
  });

  it("accepts a symmetric relation in canonical order and a directed prerequisite in either order", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const source = await seedSourceEvent(repos, learnerId);
    const [low, high] = await seedPair(admin, learnerId, source);
    await admin.db
      .insert(learnerConceptLinks)
      .values([
        linkRow(learnerId, [low, high], source, { relation: "same_concept" }),
        linkRow(learnerId, [high, low], source, { relation: "prerequisite" }),
      ]);
    const rows = await admin.db
      .select()
      .from(learnerConceptLinks)
      .where(eq(learnerConceptLinks.learnerId, learnerId));
    expect(rows).toHaveLength(2);
  });

  it("rejects an analogy without a mapping", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const source = await seedSourceEvent(repos, learnerId);
    const [low, high] = await seedPair(admin, learnerId, source);
    await expectDbError(
      admin.db
        .insert(learnerConceptLinks)
        .values(linkRow(learnerId, [low, high], source, { relation: "analogy", mapping: "   " })),
      /graph_concept_links_analogy_mapping_check/,
    );
  });
});

describeWithDatabase(
  "concept link values and pairs (PostgreSQL, ADR-036 decisions 2 and 3)",
  (database) => {
    it("keeps one link per pair and relation, whatever its status", async () => {
      const { admin, repos } = database();
      const learnerId = await seedLearner(admin);
      const source = await seedSourceEvent(repos, learnerId);
      const [low, high] = await seedPair(admin, learnerId, source);
      await admin.db
        .insert(learnerConceptLinks)
        .values(linkRow(learnerId, [low, high], source, { status: "rejected" }));
      await expectDbError(
        admin.db
          .insert(learnerConceptLinks)
          .values(linkRow(learnerId, [low, high], source, { status: "suggested" })),
        /graph_concept_links_pair_relation_unique/,
      );
    });

    it("rejects a status outside the suggested, confirmed, rejected lifecycle", async () => {
      const { admin, repos } = database();
      const learnerId = await seedLearner(admin);
      const source = await seedSourceEvent(repos, learnerId);
      const [low, high] = await seedPair(admin, learnerId, source);
      await expectDbError(
        admin.db
          .insert(learnerConceptLinks)
          .values(linkRow(learnerId, [low, high], source, { status: "archived" })),
        /graph_concept_links_status_check/,
      );
    });
  },
);

describeWithDatabase(
  "concept link scores and joint links (PostgreSQL, ADR-036 decisions 2 and 3)",
  (database) => {
    it("rejects a score outside [-1, 1] and any score on a joint link", async () => {
      const { admin, repos } = database();
      const learnerId = await seedLearner(admin);
      const source = await seedSourceEvent(repos, learnerId);
      const [low, high] = await seedPair(admin, learnerId, source);
      await expectDbError(
        admin.db
          .insert(learnerConceptLinks)
          .values(linkRow(learnerId, [low, high], source, { score: 1.5 })),
        /graph_concept_links_score_check/,
      );
      await expectDbError(
        admin.db.insert(learnerConceptLinks).values(
          linkRow(learnerId, [low, high], source, {
            relation: "analogy",
            mapping: "x",
            origin: "joint",
            score: 0.4,
          }),
        ),
        /graph_concept_links_score_check/,
      );
    });

    it("accepts a joint link without a score", async () => {
      const { admin, repos } = database();
      const learnerId = await seedLearner(admin);
      const source = await seedSourceEvent(repos, learnerId);
      const [low, high] = await seedPair(admin, learnerId, source);
      await admin.db.insert(learnerConceptLinks).values(
        linkRow(learnerId, [low, high], source, {
          origin: "joint",
          score: null,
          relation: "contrasts_with",
        }),
      );
      const rows = await admin.db
        .select()
        .from(learnerConceptLinks)
        .where(eq(learnerConceptLinks.origin, "joint"));
      expect(rows).toHaveLength(1);
    });
  },
);

describeWithDatabase("concept link references and access (PostgreSQL, ADR-025)", (database) => {
  it("refuses a link whose endpoint belongs to another learner (composite FK)", async () => {
    const { admin, repos } = database();
    const owner = await seedLearner(admin);
    const other = await seedLearner(admin);
    const source = await seedSourceEvent(repos, owner);
    const [low, high] = await seedPair(admin, owner, source);
    await expectDbError(
      admin.db.insert(learnerConceptLinks).values(linkRow(other, [low, high], source)),
      /graph_concept_links_node_a_fk/,
    );
  });

  it("removes links when a concept node is deleted (ON DELETE CASCADE)", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const source = await seedSourceEvent(repos, learnerId);
    const [low, high] = await seedPair(admin, learnerId, source);
    await admin.db.insert(learnerConceptLinks).values(linkRow(learnerId, [low, high], source));
    await admin.db.delete(learnerNodes).where(eq(learnerNodes.id, low));
    const rows = await admin.db
      .select()
      .from(learnerConceptLinks)
      .where(eq(learnerConceptLinks.learnerId, learnerId));
    expect(rows).toEqual([]);
  });

  it("hides links from another learner under row-level security", async () => {
    const { admin, repos, app } = database();
    const owner = await seedLearner(admin);
    const other = await seedLearner(admin);
    const source = await seedSourceEvent(repos, owner);
    const [low, high] = await seedPair(admin, owner, source);
    await admin.db.insert(learnerConceptLinks).values(linkRow(owner, [low, high], source));
    const visibleToOwner = await withLearnerScope(app.db, owner, (tx) =>
      tx.select().from(learnerConceptLinks),
    );
    const visibleToOther = await withLearnerScope(app.db, other, (tx) =>
      tx.select().from(learnerConceptLinks),
    );
    expect(visibleToOwner).toHaveLength(1);
    expect(visibleToOther).toEqual([]);
  });

  it("blocks inserting a link owned by a different learner (WITH CHECK)", async () => {
    const { admin, repos, app } = database();
    const owner = await seedLearner(admin);
    const other = await seedLearner(admin);
    const source = await seedSourceEvent(repos, owner);
    const [low, high] = await seedPair(admin, owner, source);
    await expectDbError(
      withLearnerScope(app.db, other, (tx) =>
        tx.insert(learnerConceptLinks).values(linkRow(owner, [low, high], source)),
      ),
      /row-level security/,
    );
  });
});
