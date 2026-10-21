import { describe, expect, it, vi } from "vitest";
import type { Job } from "../../ports/jobs.js";
import {
  CURRICULUM_COMPILE_JOB_KIND,
  type CurriculumDrafter,
  type CurriculumSource,
  type CurriculumSourceInput,
} from "../../ports/curriculum.js";
import { createMemoryCurriculumStore } from "../../infrastructure/memory/curriculum-store.js";
import { CurriculumCompileError, createCompileHandler } from "./compile-handler.js";

const OWNER = "owner-1";
const THREAD = "thread-1";

const INPUT: CurriculumSourceInput = {
  goal: "Understand calculus",
  lang: "en",
  outline: [
    { id: "s1", title: "Limits", order: 1 },
    { id: "s2", title: "Derivatives", order: 2 },
  ],
  document: "Notes on limits and derivatives.",
  existingKeys: [],
  materials: [{ id: "m1", version: "v1" }],
};

/** Two concepts grounded in the outline, with derivatives requiring limits. */
const DRAFT = {
  concepts: [
    { key: "limits", title: "Limits", summary: "What a limit is", sectionIds: ["s1"] },
    { key: "derivatives", title: "Derivatives", summary: "Rate of change", sectionIds: ["s2"] },
  ],
  prerequisites: [{ from: "derivatives", to: "limits", confidence: 0.9 }],
  representations: [],
};

function fakeSource(input: CurriculumSourceInput = INPUT) {
  return { load: vi.fn(() => Promise.resolve(input)) } satisfies CurriculumSource;
}

function fakeDrafter(draft: unknown = DRAFT) {
  return { draft: vi.fn(() => Promise.resolve(draft)) } satisfies CurriculumDrafter;
}

/** A job as the worker hands it over. Malformed payloads reach the handler through the same shape. */
function jobFor<P>(payload: P): Job<P> {
  return {
    id: "job-1",
    kind: CURRICULUM_COMPILE_JOB_KIND,
    ownerId: OWNER,
    payload,
    attempt: 1,
    status: "running",
    progress: null,
    resultRef: null,
  };
}

const context = (signal: AbortSignal = new AbortController().signal) => ({
  signal,
  progress: vi.fn(() => Promise.resolve()),
});

function sequentialIds() {
  let n = 0;
  return { next: () => `version-${String(++n)}` };
}

function setup(
  source: CurriculumSource = fakeSource(),
  drafter: CurriculumDrafter = fakeDrafter(),
) {
  const clock = { now: () => new Date("2026-10-20T10:00:00.000Z") };
  const store = createMemoryCurriculumStore({ clock, ids: sequentialIds() });
  const handler = createCompileHandler({ source, drafter, store });
  return { handler, store };
}

describe("compile handler: success", () => {
  it("stores version 1 with the prerequisite path and returns its id", async () => {
    const { handler, store } = setup();
    const id = await handler(jobFor({ threadId: THREAD }), context());
    expect(id).toBe("version-1");
    const latest = await store.latest(OWNER, THREAD);
    expect(latest).toMatchObject({ version: 1, id: "version-1" });
    expect(latest?.compiled).toMatchObject({ path: ["limits", "derivatives"] });
  });

  it("returns the stored id for a recompile with the same inputs and writes no new version", async () => {
    const { handler, store } = setup();
    const first = await handler(jobFor({ threadId: THREAD }), context());
    const second = await handler(jobFor({ threadId: THREAD }), context());
    expect(second).toBe(first);
    await expect(store.getVersion(OWNER, THREAD, 2)).resolves.toBeNull();
  });

  it("stores version 2 when a material version changed", async () => {
    const source = fakeSource();
    const { handler, store } = setup(source);
    await handler(jobFor({ threadId: THREAD }), context());
    source.load.mockResolvedValueOnce({ ...INPUT, materials: [{ id: "m1", version: "v2" }] });
    const id = await handler(jobFor({ threadId: THREAD }), context());
    expect(id).toBe("version-2");
    await expect(store.latest(OWNER, THREAD)).resolves.toMatchObject({ version: 2 });
  });
});

describe("compile handler: failure paths", () => {
  it("stops before the drafter when the source cannot load the thread", async () => {
    const source = { load: () => Promise.reject(new Error("thread gone")) };
    const drafter = fakeDrafter();
    const { handler } = setup(source, drafter);
    await expect(handler(jobFor({ threadId: THREAD }), context())).rejects.toThrow("thread gone");
    expect(drafter.draft).not.toHaveBeenCalled();
  });

  it("propagates a drafter failure and writes nothing", async () => {
    const { handler, store } = setup(fakeSource(), {
      draft: () => Promise.reject(new Error("model unavailable")),
    });
    await expect(handler(jobFor({ threadId: THREAD }), context())).rejects.toThrow(
      "model unavailable",
    );
    await expect(store.latest(OWNER, THREAD)).resolves.toBeNull();
  });

  it("fails as invalid_draft when the model output does not match the draft contract", async () => {
    const { handler, store } = setup(fakeSource(), fakeDrafter({ concepts: [] }));
    const error: unknown = await handler(jobFor({ threadId: THREAD }), context()).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(CurriculumCompileError);
    expect(error).toMatchObject({ failure: "invalid_draft", issues: [] });
    await expect(store.latest(OWNER, THREAD)).resolves.toBeNull();
  });

  it("fails as rejected with the compiler issue when a concept has no known section", async () => {
    const draft = {
      ...DRAFT,
      concepts: [
        { key: "limits", title: "Limits", summary: "What a limit is", sectionIds: ["missing"] },
      ],
      prerequisites: [],
    };
    const { handler, store } = setup(fakeSource(), fakeDrafter(draft));
    const error: unknown = await handler(jobFor({ threadId: THREAD }), context()).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(CurriculumCompileError);
    expect(error).toMatchObject({
      failure: "rejected",
      issues: [{ code: "ungrounded_concept", subject: "limits" }],
    });
    await expect(store.latest(OWNER, THREAD)).resolves.toBeNull();
  });
});

describe("compile handler: aborted jobs and payloads", () => {
  it("stops before the drafter when the job is already aborted", async () => {
    const drafter = fakeDrafter();
    const { handler } = setup(fakeSource(), drafter);
    const controller = new AbortController();
    controller.abort();
    await expect(
      handler(jobFor({ threadId: THREAD }), context(controller.signal)),
    ).rejects.toThrow();
    expect(drafter.draft).not.toHaveBeenCalled();
  });

  it("rejects a malformed payload before loading any thread", async () => {
    const source = fakeSource();
    const { handler } = setup(source);
    await expect(handler(jobFor({ threadId: "" }), context())).rejects.toThrow();
    await expect(handler(jobFor({ threadId: THREAD, extra: true }), context())).rejects.toThrow();
    expect(source.load).not.toHaveBeenCalled();
  });

  it("passes the requested goal and materials to the source, and no options when the payload names none", async () => {
    const source = fakeSource();
    const { handler } = setup(source);
    await handler(
      jobFor({ threadId: THREAD, goal: "Only derivatives", materialIds: ["m2"] }),
      context(),
    );
    await handler(jobFor({ threadId: THREAD }), context());
    expect(source.load).toHaveBeenNthCalledWith(1, OWNER, THREAD, {
      goal: "Only derivatives",
      materialIds: ["m2"],
    });
    expect(source.load).toHaveBeenNthCalledWith(2, OWNER, THREAD, {});
  });
});
