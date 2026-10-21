import { describe, expect, it } from "vitest";
import { createChallengeTrack } from "../../domain/challenge/challenge-track.js";
import { createMemoryChallengeStore } from "../memory/challenge-store.js";
import { createMemoryConceptNodes, createMemoryConceptReader } from "../memory/concept-reader.js";
import { createMemoryCurriculumStore } from "../memory/curriculum-store.js";
import { createMemoryTables } from "../memory/tables.js";

const OWNER = "owner-1";
const NOW = new Date("2026-10-20T09:00:00.000Z");
let next = 0;
const ids = { next: () => `00000000-0000-4000-8000-${String((next += 1)).padStart(12, "0")}` };

function setup() {
  const tables = createMemoryTables();
  const curriculum = createMemoryCurriculumStore({ clock: { now: () => NOW }, ids });
  const challenges = createMemoryChallengeStore(tables);
  return {
    curriculum,
    challenges,
    reader: createMemoryConceptReader(tables, { curriculum, challenges }),
  };
}

const track = (input: {
  threadId: string;
  conceptKey: string;
  conceptLabel: string;
  momentId: string | null;
}) => createChallengeTrack({ id: ids.next(), ownerId: OWNER, now: NOW, ...input });

describe("concept label reader", () => {
  it("returns the label of the track opened on a moment, never one an older sync took from the figure title", async () => {
    const { challenges, reader } = setup();
    await challenges.ensure(
      track({
        threadId: "t1",
        conceptKey: "riemann-sums",
        conceptLabel: "Riemann sums",
        momentId: "m1",
      }),
    );
    await challenges.ensure(
      track({
        threadId: "t1",
        conceptKey: "moment:m2",
        conceptLabel: "Eight thin rectangles",
        momentId: "m2",
      }),
    );
    expect(await reader.conceptForMoment(OWNER, "m1")).toBe("Riemann sums");
    expect(await reader.conceptForMoment(OWNER, "m2")).toBeNull();
    expect(await reader.conceptForMoment("someone-else", "m1")).toBeNull();
  });

  it("prefers an explicit link to a track label", async () => {
    const { challenges, reader } = setup();
    await challenges.ensure(
      track({
        threadId: "t1",
        conceptKey: "riemann-sums",
        conceptLabel: "Riemann sums",
        momentId: "m1",
      }),
    );
    reader.link(OWNER, "m1", "Definite integral");
    expect(await reader.conceptForMoment(OWNER, "m1")).toBe("Definite integral");
  });
});

describe("concept label reader — labels by concept key", () => {
  it("labels a key with the curriculum title first, then the thread's track, else null", async () => {
    const { curriculum, challenges, reader } = setup();
    await curriculum.insertVersion(OWNER, {
      threadId: "t1",
      inputHash: "a".padEnd(64, "0"),
      jobId: null,
      draft: {},
      compiled: {
        concepts: [
          { key: "limits", title: "Limits", summary: "What a limit is", sectionIds: ["s1"] },
        ],
        prerequisites: [],
        path: ["limits"],
        representations: [],
        repairs: [],
      },
    });
    await challenges.ensure(
      track({
        threadId: "t1",
        conceptKey: "riemann-sums",
        conceptLabel: "Riemann sums",
        momentId: null,
      }),
    );
    expect(await reader.labelFor(OWNER, "t1", "limits")).toBe("Limits");
    expect(await reader.labelFor(OWNER, "t1", "riemann-sums")).toBe("Riemann sums");
    expect(await reader.labelFor(OWNER, "t2", "riemann-sums")).toBeNull();
    expect(await reader.labelFor(OWNER, "t1", "unknown")).toBeNull();
  });
});

describe("memory concept nodes", () => {
  it("gives one stable uuid per owner and key", async () => {
    const nodes = createMemoryConceptNodes();
    const first = await nodes.nodeFor(OWNER, "riemann-sums", "Riemann sums");
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
    expect(await nodes.nodeFor(OWNER, "riemann-sums", "other")).toBe(first);
    expect(await nodes.nodeFor("owner-2", "riemann-sums", "Riemann sums")).not.toBe(first);
  });
});
