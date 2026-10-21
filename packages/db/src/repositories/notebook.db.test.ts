import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import type { FieldCipher } from "../crypto/field-cipher";
import { NOTEBOOK_KINDS, notebookEntries } from "../schema/interaction/notebook_entries";
import { startBoundSession } from "../testing/curriculum";
import { describeWithDatabase } from "../testing/describe-with-database";
import { newTestUlid, seedLearner } from "../testing/fixtures";
import { createRepositories } from "./index";
import type { NotebookEntryRecord } from "./ports/notebook-repository";

const sealingCipher: FieldCipher = {
  passthrough: false,
  encrypt: (_learner, plaintext) =>
    Promise.resolve({ keyVersion: 1, ciphertext: Buffer.from(plaintext).toString("base64") }),
  decrypt: (_learner, field) => Promise.resolve(Buffer.from(field.ciphertext, "base64").toString()),
  shred: () => Promise.resolve(),
};

function newEntry(
  scope: { readonly threadId: string; readonly sessionId: string },
  sourceEventId: string,
  overrides: Partial<NotebookEntryRecord> = {},
): NotebookEntryRecord {
  return {
    id: newTestUlid(),
    kind: "question",
    sourceEventId,
    threadId: scope.threadId,
    sessionId: scope.sessionId,
    momentId: null,
    text: "¿por qué la pendiente baja?",
    resolvedByEventId: null,
    createdAt: new Date("2026-10-20T10:00:00.000Z"),
    ...overrides,
  };
}

describeWithDatabase("notebook entries (PostgreSQL)", (database) => {
  it("stores entry text sealed and reads it back decrypted", async () => {
    const { admin, app, repos } = database();
    const learnerId = await seedLearner(admin);
    const { threadId, sessionId } = await startBoundSession(repos, learnerId, null);
    const utterance = newTestUlid();
    await repos.events.append(learnerId, {
      id: utterance,
      sessionId,
      type: "user.utterance",
      payload: { text: "la pendiente es negativa" },
      causationId: null,
    });
    const notebook = createRepositories(app.db, { cipher: sealingCipher }).notebook;
    const record = newEntry({ threadId, sessionId }, utterance);

    await notebook.upsertEntries(learnerId, [record]);

    const [stored] = await admin.db
      .select()
      .from(notebookEntries)
      .where(eq(notebookEntries.id, record.id));
    expect(stored?.bodySealed).not.toContain("pendiente baja");
    expect(await notebook.listEntries(learnerId)).toEqual([record]);
  });

  it("keeps a stored entry's id, text and createdAt on a repeat write, and never clears a retirement", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const { threadId, sessionId } = await startBoundSession(repos, learnerId, null);
    const source = newTestUlid();
    const first = newEntry({ threadId, sessionId }, source, { kind: "prediction", text: "subirá" });
    await repos.notebook.upsertEntries(learnerId, [first]);

    await repos.notebook.upsertEntries(learnerId, [
      {
        ...first,
        id: newTestUlid(),
        text: "otro texto",
        createdAt: new Date("2030-01-01T00:00:00.000Z"),
      },
    ]);
    expect(await repos.notebook.listEntries(learnerId)).toEqual([first]);

    const closer = newTestUlid();
    await repos.notebook.upsertEntries(learnerId, [
      { ...first, id: newTestUlid(), resolvedByEventId: closer },
    ]);
    expect((await repos.notebook.listEntries(learnerId))[0]?.resolvedByEventId).toBe(closer);

    await repos.notebook.upsertEntries(learnerId, [
      { ...first, id: newTestUlid(), resolvedByEventId: null },
    ]);
    expect((await repos.notebook.listEntries(learnerId))[0]?.resolvedByEventId).toBe(closer);
  });
});

describeWithDatabase("notebook entry listing (PostgreSQL)", (database) => {
  it("lists entries oldest first and hides them from other learners", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const otherLearner = await seedLearner(admin);
    const { threadId, sessionId } = await startBoundSession(repos, learnerId, null);
    const later = newEntry({ threadId, sessionId }, newTestUlid(), {
      createdAt: new Date("2026-10-20T10:00:05.000Z"),
    });
    const earlier = newEntry({ threadId, sessionId }, newTestUlid(), {
      kind: "justification",
      createdAt: new Date("2026-10-20T10:00:01.000Z"),
    });
    await repos.notebook.upsertEntries(learnerId, [later, earlier]);

    expect((await repos.notebook.listEntries(learnerId)).map((entry) => entry.id)).toEqual([
      earlier.id,
      later.id,
    ]);
    expect(await repos.notebook.listEntries(otherLearner)).toEqual([]);
  });
});

describeWithDatabase("notebook entry paging (PostgreSQL)", (database) => {
  it("pages through entries in listEntries order without skipping rows that tie on createdAt", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const { threadId, sessionId } = await startBoundSession(repos, learnerId, null);
    // One source event yields an entry per kind, all at the same instant: (kind, sourceEventId) cannot order them.
    const sharedSource = newTestUlid();
    const tiedAt = new Date("2026-10-20T10:00:02.000Z");
    const tied = NOTEBOOK_KINDS.map((kind) =>
      newEntry({ threadId, sessionId }, sharedSource, { kind, createdAt: tiedAt }),
    );
    const later = newEntry({ threadId, sessionId }, newTestUlid(), {
      createdAt: new Date("2026-10-20T10:00:09.000Z"),
    });
    await repos.notebook.upsertEntries(learnerId, [...tied, later]);

    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page = await repos.notebook.listEntriesPage(learnerId, { limit: 2, cursor });
      expect(page.items.length).toBeLessThanOrEqual(2);
      seen.push(...page.items.map((entry) => entry.id));
      cursor = page.nextCursor;
    } while (cursor !== null);

    expect(seen).toEqual((await repos.notebook.listEntries(learnerId)).map((entry) => entry.id));
    expect(seen).toHaveLength(tied.length + 1);
  });
});

describeWithDatabase("notebook cursor and utterances (PostgreSQL)", (database) => {
  it("reads and clears the projector cursor per learner", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const otherLearner = await seedLearner(admin);
    expect(await repos.notebook.getCursor(learnerId)).toBeNull();

    const cursor = newTestUlid();
    await repos.notebook.setCursor(learnerId, cursor);
    expect(await repos.notebook.getCursor(learnerId)).toBe(cursor);
    expect(await repos.notebook.getCursor(otherLearner)).toBeNull();

    await repos.notebook.setCursor(learnerId, null);
    expect(await repos.notebook.getCursor(learnerId)).toBeNull();
  });

  it("returns the text of user utterances only, and only for the owner", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const otherLearner = await seedLearner(admin);
    const { sessionId } = await startBoundSession(repos, learnerId, null);
    const spoken = newTestUlid();
    const notUtterance = newTestUlid();
    await repos.events.append(learnerId, {
      id: spoken,
      sessionId,
      type: "user.utterance",
      payload: { text: "hola" },
      causationId: null,
    });
    await repos.events.append(learnerId, {
      id: notUtterance,
      sessionId,
      type: "turn.user",
      payload: { text: "no es una frase del usuario" },
      causationId: null,
    });

    const texts = await repos.notebook.utterancesById(learnerId, [
      spoken,
      notUtterance,
      newTestUlid(),
    ]);
    expect([...texts.entries()]).toEqual([[spoken, "hola"]]);
    expect((await repos.notebook.utterancesById(otherLearner, [spoken])).size).toBe(0);
    expect((await repos.notebook.utterancesById(learnerId, [])).size).toBe(0);
  });

  it("rejects two entries with the same identity in one batch", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const { threadId, sessionId } = await startBoundSession(repos, learnerId, null);
    const entry = newEntry({ threadId, sessionId }, newTestUlid());

    await expect(
      repos.notebook.upsertEntries(learnerId, [entry, { ...entry, id: newTestUlid() }]),
    ).rejects.toThrow(RangeError);
  });
});
