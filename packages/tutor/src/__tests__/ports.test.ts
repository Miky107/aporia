import { describe, expect, it } from "vitest";
import { createAssembler } from "../context/assembler.js";
import { EMPTY_THREAD, createMemoryContextStore, reduceContext } from "../ports/memory-context.js";
import {
  createDefaultFallbackTexts,
  createMemoryEventLog,
  createMemoryGraphReader,
  createMemoryMomentStore,
  createMemoryScheduler,
  EMPTY_EXCERPT,
} from "../ports/memory.js";
import { completedEvent, deltaEvent, draft, reasonOf, signalOf } from "../stream/map-event.js";
import { createdEvent, patchEvents } from "../scene/patches.js";
import { degradeSpec, verifyScene } from "../scene/verify.js";
import { GUIDANCE_BY_TYPE, GUIDANCE_DEFAULT } from "@aporia/core/generated";
import { contractOf } from "../tasks/registry.js";
import {
  brokenFunctionSpec,
  functionSpec,
  grammarSpec,
  momentOf,
  timelineSpec,
} from "../testing/index.js";

describe("event log", () => {
  it("assigns a monotonic seq per session and stamps ts and schemaVersion", async () => {
    const log = createMemoryEventLog(() => 5000);
    const a = await log.append("s1", deltaEvent("t", "uno"));
    const b = await log.append("s1", deltaEvent("t", "dos"));
    const c = await log.append("s2", deltaEvent("t", "tres"));
    expect([a.data.seq, b.data.seq, c.data.seq]).toEqual([0, 1, 0]);
    expect(a.data.ts).toBe("1970-01-01T00:00:05.000Z");
    expect(a.data.schemaVersion).toBe("1");
    expect(log.forSession("s1")).toHaveLength(2);
    expect(log.events).toHaveLength(3);
    expect(log.forSession("none")).toEqual([]);
  });
});

describe("moment store and graph reader", () => {
  it("numbers figures per thread", async () => {
    const store = createMemoryMomentStore();
    expect(await store.nextFigNumber("t")).toBe(1);
    await store.put(momentOf());
    expect(await store.nextFigNumber(momentOf().threadId)).toBe(2);
    expect(await store.get(momentOf().id)).toBeDefined();
    expect(await store.get("x")).toBeUndefined();
    expect(store.all).toHaveLength(1);
    expect(await createMemoryGraphReader().excerpt("t")).toEqual(EMPTY_EXCERPT);
  });
});

describe("scheduler", () => {
  it("bounds concurrency, survives failures and reports idle", async () => {
    const scheduler = createMemoryScheduler(2);
    let active = 0;
    let peak = 0;
    const job = (name: string, fail = false) => ({
      name,
      run: async (): Promise<void> => {
        active += 1;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 5));
        active -= 1;
        if (fail) throw new Error("boom");
      },
    });
    await scheduler.idle();
    ["a", "b", "c"].forEach((n) => {
      scheduler.submit(job(n));
    });
    scheduler.submit(job("bad", true));
    await scheduler.idle();
    expect(peak).toBe(2);
    expect(scheduler.completed).toHaveLength(3);
    expect(scheduler.failed).toEqual(["bad"]);
  });
});

describe("context store", () => {
  it("projects events on write in O(1) and keeps only recent lines", async () => {
    const store = createMemoryContextStore();
    for (let i = 0; i < 7; i += 1) {
      await store.record("t", {
        kind: "turn",
        turnId: `t${String(i)}`,
        learnerText: `question ${String(i)}`,
        tutorText: `answer ${String(i)}`,
        move: "hint",
        hasResponse: true,
        pendingQuestion: false,
        ladderRung: 1,
        stuckCounter: 0,
        clarified: false,
      });
    }
    const state = await store.load("t");
    expect(state.turnCount).toBe(7);
    expect(state.recent.length).toBeLessThanOrEqual(8);
    expect(state.recent.at(-1)?.text).toBe("answer 6");
    expect(state.turnsSinceSummary).toBe(7);
    const summarized = reduceContext(state, {
      kind: "summary",
      summary: {
        established: [],
        figRefs: [],
        misconceptions: [],
        openHypotheses: [],
        pendingQuestions: [],
      },
    });
    expect(summarized.turnsSinceSummary).toBe(0);
    const learner = reduceContext(summarized, { kind: "learner", learner: { level: "advanced" } });
    expect(learner.learner.level).toBe("advanced");
    expect((await createMemoryContextStore().load("nuevo")).turnCount).toBe(0);
    expect(EMPTY_THREAD("x").threadId).toBe("x");
  });
});

describe("fallback texts", () => {
  it("are the safety texts only: the engine writes no tutor line of its own", () => {
    const texts = createDefaultFallbackTexts();
    expect(Object.keys(texts).sort()).toEqual(["crisis", "redirect"]);
    expect(texts.crisis("en")).toBeTruthy();
    expect(texts.redirect("es")).toBeTruthy();
  });
});

describe("context assembly", () => {
  it("builds the blocks a prompt declares, within budget, and memoizes by moment patch", () => {
    const assembler = createAssembler();
    const state = {
      ...EMPTY_THREAD("t"),
      objective: "Understand the Riemann sum",
      recent: Array.from(
        { length: 40 },
        (_, i) => ({ role: i % 2 === 0 ? "learner" : "tutor", text: "x".repeat(400) }) as const,
      ),
    };
    const moment = { momentId: "m", patchSeq: 1, figNumber: 1, title: "Fig", spec: functionSpec() };
    const a = assembler.assemble("plan.turn", { state, moment });
    const b = assembler.assemble("plan.turn", { state, moment });
    expect(a.blocks.length).toBeGreaterThan(0);
    expect(b.blocks.map((x) => x.hash)).toEqual(a.blocks.map((x) => x.hash));
    for (const block of a.blocks) expect(block.chars).toBe(block.text.length);
    expect(a.blocks.reduce((n, x) => n + x.chars, 0)).toBeLessThan(40 * 400);
  });

  it("renders the curriculum block for plan.turn when the thread has a curriculum", () => {
    const curriculum = {
      nextConcept: { key: "riemann_left", title: "Left sums" },
      unseenPrerequisites: [{ key: "area_under_curve", title: "Area under a curve" }],
      suggestedTemplate: "riemann-area",
    };
    const blocks = createAssembler().assemble("plan.turn", {
      state: EMPTY_THREAD("t"),
      curriculum,
    }).blocks;
    expect(blocks.find((b) => b.id === "curriculum.context")?.text).toBe(
      JSON.stringify(curriculum),
    );
  });

  it("omits the curriculum block for plan.turn when the thread has no curriculum", () => {
    const blocks = createAssembler().assemble("plan.turn", { state: EMPTY_THREAD("t") }).blocks;
    expect(blocks.some((b) => b.id === "curriculum.context")).toBe(false);
  });
});

describe("stream mapping", () => {
  it("maps runtime events to signals and failures to fallback reasons", () => {
    expect(signalOf({ type: "partial", pointer: "/say", value: "hola" } as never)).toEqual({
      type: "field",
      name: "say",
      value: "hola",
    });
    expect(signalOf({ type: "partial", pointer: "/other", value: 1 } as never)).toBeUndefined();
    expect(signalOf({ type: "usage" } as never)).toBeUndefined();
    expect(signalOf({ type: "done", result: { ok: true } } as never)?.type).toBe("done");
    expect(reasonOf("invalid_output")).toBe("invalid_output");
    expect(reasonOf("no_route")).toBe("provider_down");
    expect(reasonOf("timeout")).toBe("budget");
    expect(draft("tutor.delta", "t", { text: "x" })).toEqual({
      event: "tutor.delta",
      data: { turnId: "t", text: "x" },
    });
    expect(deltaEvent("t", "x", "m").data).toMatchObject({ momentRef: "m" });
    expect(
      completedEvent("t", { awaiting: "learner", degraded: false, reason: "done" }).event,
    ).toBe("turn.completed");
  });
});

describe("moment events", () => {
  it("announces the verified core and streams the remaining sections as patches, the last one final", () => {
    const moment = momentOf();
    const created = createdEvent(moment);
    expect(Object.keys(created.data.spec as object).sort()).toEqual([
      "model",
      "primitives",
      "version",
    ]);
    const patches = patchEvents(moment);
    expect(patches.map((p) => p.data.patchSeq)).toEqual(patches.map((_, i) => i + 1));
    expect(patches.at(-1)?.data).toMatchObject({ final: true });
    const bare = patchEvents({
      ...moment,
      spec: { version: "1", model: moment.spec.model, primitives: moment.spec.primitives },
    });
    expect(bare).toHaveLength(1);
    expect(bare[0]?.data.ops).toEqual([]);
  });
});

describe("scene verification", () => {
  it("accepts the fixtures of STEM, history and grammar", () => {
    for (const spec of [functionSpec(), timelineSpec(), grammarSpec()])
      expect(verifyScene(spec, { maxRung: "primitive" }).ok).toBe(true);
  });
  it("rejects an unknown primitive and degrades by dropping it, keeping the verified model", () => {
    const broken = brokenFunctionSpec();
    const checked = verifyScene(broken, { maxRung: "primitive" });
    expect(checked.ok).toBe(false);
    if (checked.ok) return;
    const degraded = degradeSpec(broken, checked.paths);
    expect(degraded?.primitives).toHaveLength(functionSpec().primitives.length);
    expect(degraded && verifyScene(degraded, { maxRung: "table" }).ok).toBe(true);
    expect(degradeSpec(functionSpec(), [])).toBeUndefined();
  });
  it("rejects a failing model check", () => {
    const spec = functionSpec();
    const wrong = {
      ...spec,
      model: { ...spec.model, checks: [{ at: { x: 1 }, expect: { y: 5 }, tol: 1e-9 }] },
    };
    const checked = verifyScene(wrong, { maxRung: "primitive" });
    expect(checked.ok).toBe(false);
  });
});

describe("task contracts", () => {
  it("derive a runtime prompt contract from every generated prompt", () => {
    for (const id of [
      "interpret.utterance",
      "plan.turn",
      "compose.scene",
      "explain.mechanism",
      "summarize.thread",
      "assess.justification",
    ] as const) {
      const contract = contractOf(id);
      expect(contract.taskId).toBe(id);
    }
  });
});

describe("domain guidance include", () => {
  const systemOf = (domain?: string): string => contractOf("plan.turn", domain).sections.system;

  it("gives a historical thread the historical guidance and an unknown domain the default", () => {
    expect(systemOf("historical")).toContain(GUIDANCE_BY_TYPE.historical.text);
    expect(systemOf("historical")).not.toContain(GUIDANCE_DEFAULT.text);
    expect(systemOf("underwater-basketweaving")).toContain(GUIDANCE_DEFAULT.text);
    expect(systemOf()).toContain(GUIDANCE_DEFAULT.text);
  });

  it("caches per (prompt, domain) and hashes each variant apart", () => {
    expect(contractOf("plan.turn", "historical")).toBe(contractOf("plan.turn", "historical"));
    expect(contractOf("plan.turn", "unknown-a")).toBe(contractOf("plan.turn", "unknown-b"));
    expect(contractOf("plan.turn", "historical")).not.toBe(contractOf("plan.turn", "linguistic"));
    expect(contractOf("plan.turn", "historical").templateHash).not.toBe(
      contractOf("plan.turn").templateHash,
    );
  });

  it("resolves the thread.domain include of explain.mechanism the same way", () => {
    expect(contractOf("explain.mechanism", "historical").sections.system).toContain(
      GUIDANCE_BY_TYPE.historical.text,
    );
  });
});
