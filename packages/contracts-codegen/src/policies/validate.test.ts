import { describe, expect, it } from "vitest";
import { parsePolicyExtras } from "./validate.js";

interface Doc {
  turn: Record<string, unknown>;
  runtime: { fallback: { ladder: unknown[] } } & Record<string, unknown>;
  guardrails: { defaults: Record<string, unknown>; pinned: string[]; [key: string]: unknown };
  [key: string]: unknown;
}

const base = (): Doc => ({
  turn: {
    deadlineMs: 6000,
    hardAbortMs: 8000,
    thinkingIndicatorMs: 1500,
    maxModelCalls: 6,
    maxRepairsPerTask: 1,
    figMarkerHoldMs: 1500,
    fallbackChain: ["repair", "degrade_scene", "keep_previous_moment", "socratic_text_turn"],
  },
  text: { maxQuestionsPerTurn: 1, maxSentences: 3, maxWordsPerSentence: 18 },
  context: { recentTurns: 4, summarizeEveryTurns: 6 },
  scene: { fastPath: { enabled: false, budgetMs: 1000 } },
  curriculum: {
    maxConcepts: 30,
    maxPrerequisites: 60,
    maxSections: 80,
    minEdgeConfidence: 0.4,
    linkCandidatesK: 5,
    linkSuggestThreshold: 0.8,
  },
  moves: { m: { when: "x", then: { action: "forbid_moves", moves: ["explain"] } } },
  discovery: {
    initial: "s.one",
    states: { "s.one": { moves: ["teach"] }, "s.two": { moves: ["close"] } },
    transitions: [{ id: "t.one", from: "*", when: "a == true", to: "s.two" }],
  },
  runtime: {
    retry: {},
    repair: {},
    stall: {},
    structured: {},
    fallback: { ladder: [{ kind: "give-up", reason: "socratic_text" }] },
    budget: {},
    streaming: {},
    telemetry: {},
  },
  guardrails: { defaults: { mode: "enforce" }, pinned: ["IN-07", "OUT-09"] },
  stance: { adoptAt: 0.6, switchAt: 0.75, switchAfter: 2, switchNowAt: 0.9 },
  stances: Object.fromEntries(
    ["learn", "practice", "studio", "research", "debug"].map((mode) => [mode, stanceOf()]),
  ),
});

function stanceOf(admit?: Record<string, string[]>): Record<string, unknown> {
  return {
    predictFirst: true,
    orientFirst: true,
    hiddenAnswer: true,
    widen: [],
    forbid: [],
    admit,
  };
}

describe("parsePolicyExtras", () => {
  it("accepts a complete document", () => {
    expect(parsePolicyExtras(base()).turn.deadlineMs).toBe(6000);
  });
  it("rejects a missing section and a bad guardrail mode", () => {
    const rest: Partial<Doc> = base();
    delete rest.turn;
    expect(() => parsePolicyExtras(rest)).toThrow(/turn/);
    const bad = base();
    bad.guardrails.defaults["mode"] = "maybe";
    expect(() => parsePolicyExtras(bad)).toThrow(/mode/);
  });
  it("requires a default crisis resource and langAllow within the supported languages", () => {
    const ok = base();
    ok.guardrails["safety"] = { crisisResources: { default: ["x"], ES: ["024"] } };
    ok.guardrails["input"] = { langAllow: ["en", "es"] };
    expect(parsePolicyExtras(ok).guardrails.pinned).toHaveLength(2);
    const noDefault = base();
    noDefault.guardrails["safety"] = { crisisResources: { ES: ["024"] } };
    expect(() => parsePolicyExtras(noDefault)).toThrow(/crisisResources/);
    const badLang = base();
    badLang.guardrails["input"] = { langAllow: ["en", "fr"] };
    expect(() => parsePolicyExtras(badLang)).toThrow(/langAllow/);
  });
  it("requires the ADR-036 curriculum section with thresholds in [0, 1]", () => {
    const rest: Partial<Doc> = base();
    delete rest["curriculum"];
    expect(() => parsePolicyExtras(rest)).toThrow(/curriculum/);
    const bad = base();
    bad["curriculum"] = { ...(bad["curriculum"] as object), linkSuggestThreshold: 1.5 };
    expect(() => parsePolicyExtras(bad)).toThrow(/linkSuggestThreshold/);
  });
});

describe("parsePolicyExtras — turn, runtime, discovery and stances", () => {
  it("rejects hardAbort before deadline, a ladder without give-up and template wording", () => {
    const a = base();
    a.turn["hardAbortMs"] = 100;
    expect(() => parsePolicyExtras(a)).toThrow(/hardAbortMs/);
    const b = base();
    b.runtime.fallback.ladder = [{ kind: "same-tier" }];
    expect(() => parsePolicyExtras(b)).toThrow(/give-up/);
    const c = base();
    c.turn["fallbackChain"] = ["template_turn"];
    expect(() => parsePolicyExtras(c)).toThrow(/templates/);
  });
  it("rejects discovery transitions that name undeclared states", () => {
    const d = base();
    d["discovery"] = {
      initial: "s.one",
      states: { "s.one": { moves: ["teach"] } },
      transitions: [{ id: "t.one", from: "*", when: "a == true", to: "s.ghost" }],
    };
    expect(() => parsePolicyExtras(d)).toThrow(/undeclared states: s\.ghost/);
  });
  it("requires every thread stance, admitted states the machine declares and ordered thresholds", () => {
    const missing = base();
    missing["stances"] = { learn: stanceOf() };
    expect(() => parsePolicyExtras(missing)).toThrow(/stances/);
    const ghost = base();
    (ghost["stances"] as Record<string, unknown>)["studio"] = stanceOf({ "s.ghost": ["answer"] });
    expect(() => parsePolicyExtras(ghost)).toThrow(/undeclared discovery states: s\.ghost/);
    const loose = base();
    loose["stance"] = { adoptAt: 0.9, switchAt: 0.75, switchAfter: 2, switchNowAt: 0.95 };
    expect(() => parsePolicyExtras(loose)).toThrow(/adoptAt <= switchAt/);
  });
});
