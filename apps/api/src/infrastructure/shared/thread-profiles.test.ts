import type { ContextEvent, EngineSnapshot } from "@aporia/tutor";
import { describe, expect, it, vi } from "vitest";
import { createMemoryEngineStore, parseEngine } from "./engine-store.js";
import { createProfiledContextStore, createThreadProfiles } from "./thread-profiles.js";

const ENGINE: EngineSnapshot = { state: "aporia", turnsInState: 2, exitStep: 1 };
const turn = (engine?: EngineSnapshot): ContextEvent => ({
  kind: "turn",
  turnId: "t1",
  learnerText: "hi",
  tutorText: "hello",
  move: "none",
  hasResponse: true,
  pendingQuestion: false,
  ladderRung: 0,
  stuckCounter: 0,
  clarified: false,
  engine,
});

function profiled() {
  const profiles = createThreadProfiles();
  profiles.remember("th", { goal: "integrals", lang: "en", mode: "learn", modeSource: "pending" });
  return profiles;
}

describe("profiled context store with an engine store", () => {
  it("writes a new engine position through and seeds a fresh store from it", async () => {
    const engines = createMemoryEngineStore();
    await createProfiledContextStore(profiled(), engines).record("th", turn(ENGINE));
    expect(await engines.load("th")).toEqual(ENGINE);

    const restarted = createProfiledContextStore(profiled(), engines);
    const state = await restarted.load("th");
    expect(state.engine).toEqual(ENGINE);
    expect(state.objective).toBe("integrals");
  });

  it("does not write when the turn carries no engine position", async () => {
    const engines = createMemoryEngineStore();
    await createProfiledContextStore(profiled(), engines).record("th", turn());
    expect(await engines.load("th")).toBeUndefined();
  });

  it("survives a failing engine store and reports it", async () => {
    const onError = vi.fn<(threadId: string, error: unknown) => void>();
    const broken = {
      load: () => Promise.reject(new Error("down")),
      save: () => Promise.reject(new Error("down")),
    };
    const store = createProfiledContextStore(profiled(), broken, onError);
    const next = await store.record("th", turn(ENGINE));
    expect(next.engine).toEqual(ENGINE);
    expect(onError).toHaveBeenCalledTimes(2);
  });
});

describe("profiled context store and the stance", () => {
  const stance = { mode: "debug", source: "person", streak: 0 } as const;

  it("moves the profile with the stance and writes the person's choice through", async () => {
    const profiles = profiled();
    const engines = createMemoryEngineStore();
    const store = createProfiledContextStore(profiles, engines);
    const next = await store.record("th", { kind: "stance", stance });
    expect(next.mode).toBe("debug");
    expect(profiles.find("th")).toMatchObject({ mode: "debug", modeSource: "person" });
    expect((await engines.load("th"))?.stance).toEqual(stance);
  });

  it("resumes the stored stance after a restart", async () => {
    const engines = createMemoryEngineStore();
    await engines.save("th", { ...ENGINE, stance });
    const state = await createProfiledContextStore(profiled(), engines).load("th");
    expect(state.mode).toBe("debug");
    expect(state.engine?.stance).toEqual(stance);
  });
});

describe("parseEngine", () => {
  it("accepts a snapshot and reads anything else as absent", () => {
    expect(parseEngine(ENGINE)).toEqual(ENGINE);
    expect(parseEngine({ state: "gone", turnsInState: 0, exitStep: 0 })).toBeUndefined();
    expect(parseEngine(null)).toBeUndefined();
  });
});
