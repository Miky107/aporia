import type { Repositories, ThreadCurriculumVersion } from "@aporia/db";
import { describe, expect, it, vi } from "vitest";
import { createDbCoverageReader, createDbCurriculumStore } from "./curriculum-store.js";

const OWNER = "owner-1";
const THREAD = "thread-1";
const COMPILED = {
  concepts: [{ key: "limits", title: "Limits", summary: "What a limit is", sectionIds: ["s1"] }],
  prerequisites: [],
  path: ["limits"],
  representations: [],
  repairs: [],
};

/** A row as the repository returns it, including the draft and job link that the service must not see. */
function row(version: number): ThreadCurriculumVersion {
  return {
    id: `row-${String(version)}`,
    threadId: THREAD,
    version,
    inputHash: "b".repeat(64),
    jobId: "job-9",
    draft: { raw: "model output" },
    compiled: COMPILED,
    createdAt: new Date("2026-10-20T10:00:00.000Z"),
  };
}

/** Plain spies with the repository's methods, so each call can be asserted. `found = false` makes reads return null. */
function fakeCurriculum({
  found = true,
  created = true,
}: { found?: boolean; created?: boolean } = {}) {
  const repo = {
    insertVersion: vi.fn(() => Promise.resolve({ version: row(1), created })),
    latest: vi.fn(() => Promise.resolve(found ? row(2) : null)),
    getVersion: vi.fn(() => Promise.resolve(found ? row(1) : null)),
    listVersions: vi.fn(() => Promise.resolve([])),
  };
  return { repo, repos: { curriculum: repo } satisfies Pick<Repositories, "curriculum"> };
}

describe("db curriculum store: mapping", () => {
  it("maps a stored row without its draft or job link", async () => {
    const { repos } = fakeCurriculum();
    const latest = await createDbCurriculumStore(repos).latest(OWNER, THREAD);
    expect(latest).toEqual({
      id: "row-2",
      threadId: THREAD,
      version: 2,
      inputHash: "b".repeat(64),
      createdAt: new Date("2026-10-20T10:00:00.000Z"),
      compiled: COMPILED,
    });
  });

  it("passes created through from the repository", async () => {
    const { repos, repo } = fakeCurriculum({ created: false });
    const input = {
      threadId: THREAD,
      inputHash: "b".repeat(64),
      jobId: null,
      draft: {},
      compiled: COMPILED,
    };
    const result = await createDbCurriculumStore(repos).insertVersion(OWNER, input);
    expect(result.created).toBe(false);
    expect(result.version.id).toBe("row-1");
    expect(repo.insertVersion).toHaveBeenCalledWith(OWNER, input);
  });

  it("passes null through for a missing latest version and a missing version number", async () => {
    const { repos, repo } = fakeCurriculum({ found: false });
    const store = createDbCurriculumStore(repos);
    await expect(store.latest(OWNER, THREAD)).resolves.toBeNull();
    await expect(store.getVersion(OWNER, THREAD, 4)).resolves.toBeNull();
    expect(repo.latest).toHaveBeenCalledWith(OWNER, THREAD);
    expect(repo.getVersion).toHaveBeenCalledWith(OWNER, THREAD, 4);
  });
});

describe("db coverage reader", () => {
  it("forwards the owner and thread to the coverage repository and returns its marks", async () => {
    const summaries = [
      {
        threadId: THREAD,
        conceptKey: "limits",
        mark: "seen" as const,
        firstAt: new Date("2026-10-20T10:00:00.000Z"),
        lastAt: new Date("2026-10-20T10:00:00.000Z"),
      },
    ];
    const coverage = { listForThread: vi.fn(() => Promise.resolve(summaries)) };
    const reader = createDbCoverageReader({ coverage });
    await expect(reader.listForThread(OWNER, THREAD)).resolves.toEqual(summaries);
    expect(coverage.listForThread).toHaveBeenCalledWith(OWNER, THREAD);
  });
});
