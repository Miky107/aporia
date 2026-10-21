import { describe, expect, it, vi } from "vitest";
import { summarizeCoverage, type CoverageMarkEvent, type CoverageMarkSummary } from "@aporia/graph";
import { DomainError, notFound } from "../../domain/errors.js";
import type { Thread } from "../../domain/thread/thread.js";
import type {
  CoverageReader,
  CurriculumStore,
  StoredCurriculumVersion,
} from "../../ports/curriculum.js";
import type { Job, JobQueue } from "../../ports/jobs.js";
import type { MaterialView, MaterialsService } from "../../ports/materials.js";
import type { ThreadService } from "../thread-service.js";
import { createCurriculumService } from "./curriculum-service.js";

const OWNER = "owner-1";
const THREAD = "thread-1";
const COMPILED = {
  concepts: [{ key: "limits", title: "Limits", summary: "What a limit is", sectionIds: ["s1"] }],
  prerequisites: [],
  path: ["limits"],
  representations: [],
  repairs: [],
};

const THREAD_ROW: Thread = {
  id: THREAD,
  ownerId: OWNER,
  title: "Calculus",
  goal: "Understand limits",
  lang: "en",
  mode: "learn",
  modeSource: "pending",
  state: "active",
  lastMomentId: null,
  createdAt: new Date("2026-10-20T09:00:00.000Z"),
  updatedAt: new Date("2026-10-20T09:00:00.000Z"),
};

function stored(version: number): StoredCurriculumVersion {
  return {
    id: `v-${String(version)}`,
    threadId: THREAD,
    version,
    inputHash: "a".repeat(64),
    createdAt: new Date("2026-10-20T10:00:00.000Z"),
    compiled: COMPILED,
  };
}

/** Plain spies, not the port type, so the tests can assert on each call. */
function fakeStore(
  latest: StoredCurriculumVersion | null,
  byNumber: StoredCurriculumVersion | null = null,
) {
  return {
    insertVersion: vi.fn(() => Promise.reject(new Error("the service never writes versions"))),
    latest: vi.fn(() => Promise.resolve(latest)),
    getVersion: vi.fn(() => Promise.resolve(byNumber)),
  };
}

type EnqueueOptions = { readonly dedupeKey?: string } | undefined;

function fakeJobs() {
  const enqueue = vi.fn(<P>(kind: string, ownerId: string, payload: P): Promise<Job<P>> =>
    Promise.resolve({
      id: "job-1",
      kind,
      ownerId,
      payload,
      attempt: 0,
      status: "queued",
      progress: null,
      resultRef: null,
    }),
  );
  const jobs: JobQueue = {
    enqueue,
    get: vi.fn(() => Promise.resolve(null)),
    cancel: vi.fn(() => Promise.resolve(false)),
  };
  return { jobs, enqueue };
}

function fakeCoverage(summaries: readonly CoverageMarkSummary[]) {
  return { listForThread: vi.fn(() => Promise.resolve(summaries)) };
}

function materialView(id: string, status: MaterialView["status"]): MaterialView {
  return {
    id,
    title: `Notes ${id}`,
    kind: "markdown",
    origin: "upload",
    originUrl: null,
    mime: "text/markdown",
    sizeBytes: 100,
    status,
    failureCode: null,
    chunkCount: 1,
    summary: null,
    outline: [],
    createdAt: "2026-10-01T00:00:00.000Z",
  };
}

/** The owner's materials by id and status; an id not in the map is not the learner's. */
function fakeMaterials(
  statuses: ReadonlyMap<string, MaterialView["status"]> = new Map([["m1", "ready"]]),
): Pick<MaterialsService, "get"> {
  return {
    get: vi.fn((_ownerId: string, materialId: string) => {
      const status = statuses.get(materialId);
      return Promise.resolve(status === undefined ? undefined : materialView(materialId, status));
    }),
  };
}

/** Only the owner has the thread; anyone else gets the same not-found a missing thread gets. */
const threads: Pick<ThreadService, "require"> = {
  require: (ownerId, threadId) =>
    ownerId === OWNER && threadId === THREAD
      ? Promise.resolve(THREAD_ROW)
      : Promise.reject(notFound("thread")),
};

function build(
  store: CurriculumStore = fakeStore(null),
  coverage: CoverageReader = fakeCoverage([]),
  jobs: JobQueue = fakeJobs().jobs,
  materials: Pick<MaterialsService, "get"> = fakeMaterials(),
) {
  return createCurriculumService({ threads, store, coverage, jobs, materials });
}

describe("curriculum service: read", () => {
  it("returns the latest version as the contract view", async () => {
    const view = await build(fakeStore(stored(2))).read(OWNER, THREAD);
    expect(view).toEqual({
      version: 2,
      inputHash: "a".repeat(64),
      createdAt: "2026-10-20T10:00:00.000Z",
      compiled: COMPILED,
    });
  });

  it("reads one version by number", async () => {
    const store = fakeStore(stored(2), stored(1));
    const view = await build(store).read(OWNER, THREAD, 1);
    expect(view.version).toBe(1);
    expect(store.getVersion).toHaveBeenCalledWith(OWNER, THREAD, 1);
    expect(store.latest).not.toHaveBeenCalled();
  });

  it("answers not_found when the thread has no curriculum yet", async () => {
    await expect(build(fakeStore(null)).read(OWNER, THREAD)).rejects.toBeInstanceOf(DomainError);
    await expect(build(fakeStore(null)).read(OWNER, THREAD)).rejects.toMatchObject({
      kind: "not_found",
      message: "curriculum not found",
    });
  });

  it("answers not_found for a version number that does not exist", async () => {
    await expect(build(fakeStore(stored(1), null)).read(OWNER, THREAD, 9)).rejects.toMatchObject({
      kind: "not_found",
    });
  });
});

describe("curriculum service: thread ownership", () => {
  it("refuses every method for a foreign owner before reading or writing anything", async () => {
    const store = fakeStore(stored(1));
    const coverage = fakeCoverage([]);
    const { jobs, enqueue } = fakeJobs();
    const service = build(store, coverage, jobs);
    await expect(service.read("foreign", THREAD)).rejects.toMatchObject({ kind: "not_found" });
    await expect(service.requestCompile("foreign", THREAD)).rejects.toMatchObject({
      kind: "not_found",
    });
    await expect(service.coverage("foreign", THREAD)).rejects.toMatchObject({ kind: "not_found" });
    expect(store.latest).not.toHaveBeenCalled();
    expect(coverage.listForThread).not.toHaveBeenCalled();
    expect(enqueue).not.toHaveBeenCalled();
  });
});

describe("curriculum service: requestCompile", () => {
  it("enqueues one curriculum.compile job keyed by thread and returns the public job view", async () => {
    const { jobs, enqueue } = fakeJobs();
    const job = await build(fakeStore(null), fakeCoverage([]), jobs).requestCompile(OWNER, THREAD);
    expect(enqueue).toHaveBeenCalledWith(
      "curriculum.compile",
      OWNER,
      { threadId: THREAD },
      {
        dedupeKey: `curriculum.compile:${THREAD}`,
        maxAttempts: 2,
      },
    );
    expect(job).toEqual({
      id: "job-1",
      kind: "curriculum.compile",
      status: "queued",
      attempt: 0,
      progress: null,
      resultRef: null,
    });
    expect(job).not.toHaveProperty("ownerId");
    expect(job).not.toHaveProperty("payload");
  });

  it("passes the goal and materials through and keys a scoped request apart from the plain one", async () => {
    const { jobs, enqueue } = fakeJobs();
    const materials = fakeMaterials(
      new Map([
        ["m1", "ready"],
        ["m2", "ready"],
      ]),
    );
    await build(fakeStore(null), fakeCoverage([]), jobs, materials).requestCompile(OWNER, THREAD, {
      goal: "Only derivatives",
      materialIds: ["m2", "m1"],
    });
    expect(enqueue).toHaveBeenCalledWith(
      "curriculum.compile",
      OWNER,
      { threadId: THREAD, goal: "Only derivatives", materialIds: ["m2", "m1"] },
      {
        dedupeKey: expect.stringMatching(
          new RegExp(`^curriculum\\.compile:${THREAD}:[0-9a-f]{16}$`),
        ) as string,
        maxAttempts: 2,
      },
    );
  });
});

describe("curriculum service: requestCompile scopes and checks", () => {
  it("gives each different scope its own key, so one request never returns another's job", async () => {
    const { jobs, enqueue } = fakeJobs();
    const service = build(fakeStore(null), fakeCoverage([]), jobs);
    await service.requestCompile(OWNER, THREAD, { goal: "Only derivatives" });
    await service.requestCompile(OWNER, THREAD, { goal: "Only limits" });
    const keys = enqueue.mock.calls.map(
      (call) => (call as unknown as [unknown, unknown, unknown, EnqueueOptions])[3]?.dedupeKey,
    );
    expect(keys[0]).not.toBe(keys[1]);
    expect(keys.every((key) => key !== `curriculum.compile:${THREAD}`)).toBe(true);
  });

  it("answers not_found for a named material the learner does not have, and enqueues nothing", async () => {
    const { jobs, enqueue } = fakeJobs();
    const service = build(fakeStore(null), fakeCoverage([]), jobs);
    await expect(
      service.requestCompile(OWNER, THREAD, { materialIds: ["m-foreign"] }),
    ).rejects.toMatchObject({ kind: "not_found" });
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("answers invalid for a named material that is still processing, and enqueues nothing", async () => {
    const { jobs, enqueue } = fakeJobs();
    const service = build(
      fakeStore(null),
      fakeCoverage([]),
      jobs,
      fakeMaterials(new Map([["m1", "queued"]])),
    );
    await expect(
      service.requestCompile(OWNER, THREAD, { materialIds: ["m1"] }),
    ).rejects.toMatchObject({ kind: "invalid" });
    expect(enqueue).not.toHaveBeenCalled();
  });
});

describe("curriculum service: coverage", () => {
  it("reduces the ledger to one row per concept with first-time marks", async () => {
    const events: CoverageMarkEvent[] = [
      {
        eventId: "e1",
        threadId: THREAD,
        conceptKey: "limits",
        mark: "seen",
        at: new Date("2026-10-20T10:00:00.000Z"),
      },
      {
        eventId: "e2",
        threadId: THREAD,
        conceptKey: "limits",
        mark: "practiced",
        at: new Date("2026-10-20T11:00:00.000Z"),
      },
      {
        eventId: "e3",
        threadId: THREAD,
        conceptKey: "derivatives",
        mark: "seen",
        at: new Date("2026-10-20T09:00:00.000Z"),
      },
    ];
    const rows = await build(fakeStore(null), fakeCoverage(summarizeCoverage(events))).coverage(
      OWNER,
      THREAD,
    );
    expect(rows.map((row) => row.conceptKey).sort()).toEqual(["derivatives", "limits"]);
    expect(rows.find((row) => row.conceptKey === "limits")).toEqual({
      conceptKey: "limits",
      current: "practiced",
      lastAt: "2026-10-20T11:00:00.000Z",
      marks: { seen: "2026-10-20T10:00:00.000Z", practiced: "2026-10-20T11:00:00.000Z" },
    });
  });

  it("answers an empty list for a thread with no marks", async () => {
    await expect(build().coverage(OWNER, THREAD)).resolves.toEqual([]);
  });
});
