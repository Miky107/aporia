import { randomUUID } from "node:crypto";
import type {
  ChallengeInterpretInput,
  ChallengeReplyInput,
  ChallengeWriteInput,
} from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import { uuidGenerator } from "../../adapters/system/ids.js";
import type { ChallengeTrack } from "../../domain/challenge/challenge-track.js";
import { START_LEVEL } from "../../domain/challenge/challenge-track.js";
import type { ThreadMode } from "../../domain/thread/thread.js";
import {
  createFakeChallengeModel,
  type FakeChallengeOptions,
} from "../../infrastructure/memory/fake-challenge-model.js";
import { createMemoryPersistence } from "../../infrastructure/memory/persistence.js";
import type { ChallengeModel } from "../../ports/challenges.js";
import type { Persistence } from "../../ports/persistence.js";
import { createFakeJobQueue, type FakeJobQueue } from "../../test-support/fake-jobs.js";
import { MOMENT_TITLE, seedMoment } from "../../test-support/idor-fixtures.js";
import { CHALLENGE_PREPARE_JOB, type ChallengeDeps } from "./deps.js";
import { prepareChallenge } from "./prepare.js";
import { createChallengeService } from "./service.js";
import { syncChallenges } from "./sync.js";

const OWNER = "owner-1";
const DAY_MS = 86_400_000;
/** Words the reply must never carry: no verdict, no grade. */
const VERDICT = /\b(correct|incorrect|wrong|right answer|well done|great job|score|grade)\b/iu;

interface World {
  readonly deps: ChallengeDeps;
  readonly persistence: Persistence;
  readonly jobs: FakeJobQueue;
  readonly threadId: string;
  readonly clock: { now: () => Date; advance: (ms: number) => void };
  readonly writes: ChallengeWriteInput[];
  readonly replies: ChallengeReplyInput[];
  readonly readings: ChallengeInterpretInput[];
}

/** Records what the challenge tasks receive, so a test can check the server state each call carries. */
function spying(
  model: ChallengeModel,
  seen: {
    writes: ChallengeWriteInput[];
    replies: ChallengeReplyInput[];
    readings: ChallengeInterpretInput[];
  },
): ChallengeModel {
  return {
    nameConcepts: (input) => model.nameConcepts(input),
    writeChallenge: (input) => {
      seen.writes.push(input);
      return model.writeChallenge(input);
    },
    interpretChallenge: (input) => {
      seen.readings.push(input);
      return model.interpretChallenge(input);
    },
    replyToChallenge: (input) => {
      seen.replies.push(input);
      return model.replyToChallenge(input);
    },
  };
}

async function world(
  options: FakeChallengeOptions = {},
  mode: ThreadMode = "learn",
): Promise<World> {
  let now = new Date("2026-10-20T09:00:00.000Z");
  const clock = { now: () => now, advance: (ms: number) => (now = new Date(now.getTime() + ms)) };
  const persistence = createMemoryPersistence({ clock, ids: uuidGenerator, logger: silentLogger });
  const thread = await persistence.threads.create({
    ownerId: OWNER,
    goal: "Areas under curves",
    lang: "en",
  });
  const session = await persistence.sessions.start(OWNER, thread.id);
  await seedMoment(persistence, { threadId: thread.id, sessionId: session.id, goal: thread.goal });
  const jobs = createFakeJobQueue();
  const writes: ChallengeWriteInput[] = [];
  const replies: ChallengeReplyInput[] = [];
  const readings: ChallengeInterpretInput[] = [];
  const threads = {
    ...persistence.threads,
    findById: async (ownerId: string, threadId: string) => {
      const found = await persistence.threads.findById(ownerId, threadId);
      return found === undefined ? undefined : { ...found, mode };
    },
  };
  const deps: ChallengeDeps = {
    challenges: persistence.challenges,
    reviews: persistence.reviews,
    threads,
    sessions: persistence.sessions,
    moments: persistence.moments,
    concepts: persistence.concepts,
    conceptNodes: persistence.conceptNodes,
    coverage: persistence.coverage,
    store: persistence.notebook,
    learnerEvents: persistence.learnerEvents,
    events: persistence.events,
    model: spying(createFakeChallengeModel(options), { writes, replies, readings }),
    jobs,
    ids: { next: () => randomUUID() },
    clock,
    logger: silentLogger,
  };
  return { deps, persistence, jobs, threadId: thread.id, clock, writes, replies, readings };
}

/** Sync, prepare every queued track, then move past the due date. */
async function preparedTrack(w: World): Promise<ChallengeTrack> {
  await syncChallenges(w.deps, OWNER);
  const queued = w.jobs.enqueued.filter((job) => job.kind === CHALLENGE_PREPARE_JOB);
  for (const job of queued) {
    await prepareChallenge(w.deps, OWNER, (job.payload as { challengeId: string }).challengeId);
  }
  w.clock.advance(2 * DAY_MS);
  const [track] = await w.persistence.challenges.list(OWNER);
  if (track?.current === null || track === undefined) throw new Error("no prepared track");
  return track;
}

describe("challenge sync and prepare", () => {
  it("opens a track per worked concept and writes a new problem in the frame of the thread's mode", async () => {
    const w = await world({}, "studio");
    const track = await preparedTrack(w);
    expect(track.current?.frame).toBe("design_constraint");
    expect(w.writes[0]).toMatchObject({
      mode: "studio",
      kind: "solve",
      level: START_LEVEL,
      support: "independent",
    });
    expect(w.writes[0]?.previous).toEqual([]);
  });

  it("labels the track with the concept challenge.name gives the figure, never the figure title, and names it once", async () => {
    const w = await world();
    const named: string[][] = [];
    const model = w.deps.model;
    const deps = {
      ...w.deps,
      model: {
        ...model,
        nameConcepts: (input: Parameters<typeof model.nameConcepts>[0]) => (
          named.push(input.moments),
          model.nameConcepts(input)
        ),
      },
    };
    await syncChallenges(deps, OWNER);
    await syncChallenges(deps, OWNER);
    const [track] = await w.persistence.challenges.list(OWNER);
    expect(track?.conceptLabel).toBe("Areas under curves 1");
    expect(named).toEqual([[MOMENT_TITLE]]);
  });

  it("opens no track when the name only repeats the figure title or the naming call fails", async () => {
    const w = await world();
    const echo = {
      ...w.deps.model,
      nameConcepts: () =>
        Promise.resolve({ concepts: [{ index: 0, label: ` ${MOMENT_TITLE.toUpperCase()} ` }] }),
    };
    await syncChallenges({ ...w.deps, model: echo }, OWNER);
    const failing = {
      ...w.deps.model,
      nameConcepts: () => Promise.reject(new Error("provider down")),
    };
    await syncChallenges({ ...w.deps, model: failing }, OWNER);
    expect(await w.persistence.challenges.list(OWNER)).toHaveLength(0);
  });
});

describe("challenge sync and the next problem", () => {
  it("is idempotent: a second sync opens no track twice", async () => {
    const w = await world();
    await syncChallenges(w.deps, OWNER);
    await syncChallenges(w.deps, OWNER);
    expect(await w.persistence.challenges.list(OWNER)).toHaveLength(1);
  });

  it("feeds the earlier problems back so the next one moves away from them", async () => {
    const w = await world();
    const track = await preparedTrack(w);
    const service = createChallengeService(w.deps);
    await service.attempt(
      OWNER,
      track.id,
      "I would split it into strips and add them.",
      w.clock.now(),
    );
    await prepareChallenge(w.deps, OWNER, track.id);
    expect(w.writes.at(-1)?.previous).toEqual([track.current?.problem]);
    expect(w.writes.at(-1)).toMatchObject({ kind: "transfer", level: START_LEVEL + 1 });
  });
});

describe("challenge prepare retry", () => {
  /** A writer whose first drafts repeat the worked example, so novelty rejects them. */
  function overlapping(w: World, drafts: number, calls: ChallengeWriteInput[]): ChallengeDeps {
    const fake = w.deps.model;
    const model: ChallengeModel = {
      ...fake,
      writeChallenge: async (input) => {
        calls.push(input);
        const draft = await fake.writeChallenge(input);
        return calls.length <= drafts ? { ...draft, problem: `${MOMENT_TITLE} once more` } : draft;
      },
    };
    return { ...w.deps, model };
  }

  /** The id of the one track a fresh world syncs, not yet prepared. */
  async function unpreparedId(w: World): Promise<string> {
    await syncChallenges(w.deps, OWNER);
    const [track] = await w.persistence.challenges.list(OWNER);
    return track?.id ?? "";
  }

  it("tells the retry why the last draft was rejected, so the next one changes the problem", async () => {
    const w = await world();
    const id = await unpreparedId(w);
    const calls: ChallengeWriteInput[] = [];
    await prepareChallenge(overlapping(w, 1, calls), OWNER, id);
    expect(calls).toHaveLength(2);
    expect(calls[0]?.repair).toBeNull();
    expect(calls[1]?.repair?.problem).toBe(`${MOMENT_TITLE} once more`);
    expect(calls[1]?.repair?.reasons).toContain("novelty.overlap");
    expect((await w.persistence.challenges.get(OWNER, id))?.current).not.toBeNull();
  });

  it("keeps the repair bounded and leaves the track unprepared when every draft fails", async () => {
    const w = await world();
    const id = await unpreparedId(w);
    const calls: ChallengeWriteInput[] = [];
    await prepareChallenge(overlapping(w, 9, calls), OWNER, id);
    expect(calls).toHaveLength(3);
    const sizes = calls.slice(1).map((call) => call.repair?.reasons.length ?? -1);
    expect(sizes.every((size) => size >= 1 && size <= 4)).toBe(true);
    expect((await w.persistence.challenges.get(OWNER, id))?.current).toBeNull();
  });
});

describe("challenge attempts", () => {
  it("records an unsupported success as independent evidence and replies without a verdict", async () => {
    const w = await world({ outcome: "full", certainty: "high" });
    const track = await preparedTrack(w);
    const service = createChallengeService(w.deps);
    const out = await service.attempt(
      OWNER,
      track.id,
      "Split it into strips and add them up.",
      w.clock.now(),
    );
    expect(out.reply).not.toMatch(VERDICT);
    expect(out.guided).toBeNull();
    expect(w.replies[0]?.moves).not.toContain("hint");
    expect(w.replies[0]?.moves).not.toContain("shift_scene");
    const coverage = await w.persistence.coverage.listForThread(OWNER, w.threadId);
    expect(
      coverage.some((row) => row.conceptKey === track.conceptKey && row.mark === "independent"),
    ).toBe(true);
    const after = await w.persistence.challenges.get(OWNER, track.id);
    expect(after).toMatchObject({ stage: "transfer", level: START_LEVEL + 1, current: null });
    expect(w.jobs.enqueued.at(-1)?.kind).toBe(CHALLENGE_PREPARE_JOB);
    const stored = await w.persistence.learnerEvents.listAfter(OWNER, null, 100);
    const evidence = stored.find((event) => event.type === "evidence.recorded");
    const knId = await w.persistence.conceptNodes.nodeFor(
      OWNER,
      track.conceptKey,
      track.conceptLabel,
    );
    expect(evidence?.payload).toMatchObject({
      knIds: [knId],
      conceptKeys: [track.conceptKey],
      helpLevel: 0,
    });
  });

  it("steps back and offers to reopen the concept together after a stuck attempt", async () => {
    const w = await world({ outcome: "none", stuck: true });
    const track = await preparedTrack(w);
    const out = await createChallengeService(w.deps).attempt(
      OWNER,
      track.id,
      "I don't know where to start.",
      w.clock.now(),
    );
    expect(out.guided).toEqual({ threadId: track.threadId, conceptLabel: track.conceptLabel });
    expect(w.replies[0]?.offerGuided).toBe(true);
    const after = await w.persistence.challenges.get(OWNER, track.id);
    expect(after).toMatchObject({ support: "stepped", level: START_LEVEL - 1 });
    const coverage = await w.persistence.coverage.listForThread(OWNER, w.threadId);
    expect(coverage.some((row) => row.mark === "independent")).toBe(false);
  });

  it("checks a computed answer with the engine: a full reading with the wrong number is partial", async () => {
    const w = await world({ outcome: "full", answerExpr: "3*4", statedValue: 11 });
    const track = await preparedTrack(w);
    expect(track.current?.answer?.value).toBe(12);
    await createChallengeService(w.deps).attempt(OWNER, track.id, "It comes to 11.", w.clock.now());
    const after = await w.persistence.challenges.get(OWNER, track.id);
    expect(after?.history.at(-1)).toMatchObject({ outcome: "partial", verifier: "engine" });
  });
});

describe("challenge attempts against the private answer key", () => {
  it("never lets a reading downgrade a correct, shown result: the live probe, a matrix times a vector with a zero term", async () => {
    const w = await world({ outcome: "partial", keyExprs: ["2*3+3*4+1*2", "4*3+0*4+5*2"] });
    const track = await preparedTrack(w);
    expect(track.current?.check).toMatchObject({ kind: "vector", values: [20, 22] });
    const answer =
      "Sucursal 1: 2·3+3·4+1·2=6+12+2=20. Sucursal 2: 4·3+0·4+5·2=12+0+10=22. Resultado (20, 22)";
    const out = await createChallengeService(w.deps).attempt(
      OWNER,
      track.id,
      answer,
      w.clock.now(),
    );
    expect(w.readings[0]).toMatchObject({ resultCheck: "matches", workShown: true });
    expect(w.replies[0]).toMatchObject({ resultCheck: "matches", focus: null, mode: "move_on" });
    expect(out.mode).toBe("move_on");
    expect(out.reply).not.toMatch(VERDICT);
    const after = await w.persistence.challenges.get(OWNER, track.id);
    expect(after?.history.at(-1)).toMatchObject({ outcome: "full", verifier: "engine" });
  });
});

describe("challenge attempts the key cannot settle", () => {
  it("keeps a bare correct result as the reading has it: the work was not shown", async () => {
    const w = await world({ outcome: "partial", keyExprs: ["2*3+3*4+1*2", "4*3+0*4+5*2"] });
    const track = await preparedTrack(w);
    await createChallengeService(w.deps).attempt(OWNER, track.id, "(20, 22)", w.clock.now());
    expect(w.readings[0]).toMatchObject({ resultCheck: "matches", workShown: false });
    const after = await w.persistence.challenges.get(OWNER, track.id);
    expect(after?.history.at(-1)).toMatchObject({ outcome: "partial", verifier: "engine" });
  });

  it("hands a wrong result to the reading as a fact and asks about the step it cites, never one that is right", async () => {
    const wrong =
      "Sucursal 1: 2·3+3·4+1·2=6+12+2=20. Sucursal 2: 4·3+0·4+5·2=12+0+10=21. Resultado (20, 21)";
    const w = await world({
      outcome: "full",
      keyExprs: ["2*3+3*4+1*2", "4*3+0*4+5*2"],
      step: "4·3+0·4+5·2=12+0+10=21",
    });
    const track = await preparedTrack(w);
    await createChallengeService(w.deps).attempt(OWNER, track.id, wrong, w.clock.now());
    expect(w.readings[0]).toMatchObject({ resultCheck: "differs", workShown: true });
    expect(JSON.stringify(w.readings[0])).not.toContain("22");
    expect(w.replies[0]).toMatchObject({
      resultCheck: "differs",
      focus: "4·3+0·4+5·2=12+0+10=21",
      mode: "follow_up",
    });
    const after = await w.persistence.challenges.get(OWNER, track.id);
    expect(after?.history.at(-1)).toMatchObject({ outcome: "partial", verifier: "engine" });
  });

  it("drops a cited step that is itself sound, so the reply never questions it", async () => {
    const wrong =
      "Sucursal 1: 2·3+3·4+1·2=6+12+2=20. Sucursal 2: 4·3+0·4+5·2=12+0+10=21. Resultado (20, 21)";
    const sound = await world({
      outcome: "full",
      keyExprs: ["2*3+3*4+1*2", "4*3+0*4+5*2"],
      step: "2·3+3·4+1·2=6+12+2=20",
    });
    const other = await preparedTrack(sound);
    await createChallengeService(sound.deps).attempt(OWNER, other.id, wrong, sound.clock.now());
    expect(sound.readings[0]).toMatchObject({ resultCheck: "differs" });
    expect(sound.replies[0]?.focus).toBeNull();
  });

  it("reads a problem with no checkable result by the rubric alone", async () => {
    const w = await world({ outcome: "full" });
    const track = await preparedTrack(w);
    expect(track.current?.check).toBeNull();
    await createChallengeService(w.deps).attempt(
      OWNER,
      track.id,
      "I would split it into strips and add them.",
      w.clock.now(),
    );
    expect(w.readings[0]).toMatchObject({ resultCheck: "not_checked" });
    expect(w.replies[0]).toMatchObject({ resultCheck: "not_checked", focus: null });
    const after = await w.persistence.challenges.get(OWNER, track.id);
    expect(after?.history.at(-1)).toMatchObject({ outcome: "full", verifier: "rubric" });
  });
});

describe("challenge attempts without a verdict to give", () => {
  it("changes nothing on an unclear attempt and asks one question", async () => {
    const w = await world({ outcome: "unclear" });
    const track = await preparedTrack(w);
    const out = await createChallengeService(w.deps).attempt(OWNER, track.id, "hmm", w.clock.now());
    expect(out.mode).toBe("clarify");
    expect(await w.persistence.challenges.get(OWNER, track.id)).toEqual(track);
    expect(await w.persistence.coverage.listForThread(OWNER, w.threadId)).toHaveLength(0);
  });

  it("rejects an attempt at a challenge of another owner", async () => {
    const w = await world();
    const track = await preparedTrack(w);
    await expect(
      createChallengeService(w.deps).attempt("someone-else", track.id, "x", w.clock.now()),
    ).rejects.toThrow(/not found/u);
  });
});

describe("challenge due count and up next", () => {
  it("counts due prepared challenges and serves one when no recall is due", async () => {
    const w = await world();
    await preparedTrack(w);
    const service = createChallengeService(w.deps);
    expect(await service.dueCount(OWNER, w.clock.now())).toBe(1);
    expect(await service.upNextKind(OWNER, w.clock.now(), false)).toBe("challenge");
    expect(await service.upNextKind(OWNER, w.clock.now(), true)).toBe("recall");
  });
});
