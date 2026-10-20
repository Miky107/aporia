import { describe, expect, it } from "vitest";
import { GuardrailsConfigSchema, parseGuardrailsConfig } from "../config/schema.js";
import { defineGuard, lift } from "../define.js";
import { memoryMetrics, sample } from "../metrics.js";
import { pipeline, safeCheck } from "../pipeline.js";
import { block, flag, flagIf, pass, worstVerdict } from "../results.js";
import { HoldBack, streamPipeline } from "../stream-pipeline.js";
import { makeContext } from "../testing.js";
import type { StreamGuard } from "../types.js";

const upper = defineGuard<string>("G-UP", (s) => flag(s.toUpperCase(), { reasons: ["up"] }));
const stop = defineGuard<string>("G-STOP", (s) => block(s, { reasons: ["stop"], fallback: "text" }));
const boom = defineGuard<string>("G-BOOM", () => {
  throw new Error("x");
});

describe("pipeline modes", () => {
  it("enforce applies values and short-circuits on the first block", () => {
    const sink = memoryMetrics();
    const r = pipeline([upper, stop, upper], { sink }).check("a", makeContext());
    expect(r).toMatchObject({ verdict: "block", value: "A", fallback: "text", reasons: ["G-UP:up", "G-STOP:stop"] });
    expect(sink.samples.filter((s) => s.name === "guard_latency_us")).toHaveLength(2);
    expect(sink.samples.some((s) => s.name === "guard_block_rate")).toBe(true);
  });

  it("off skips the guard", () => {
    const ctx = makeContext({}, { modes: { "G-STOP": "off" } });
    expect(pipeline([stop]).check("a", ctx).verdict).toBe("pass");
  });

  it("shadow measures but neither blocks nor rewrites", () => {
    const ctx = makeContext({}, { modes: { "G-STOP": "shadow", "G-UP": "shadow" } });
    const r = pipeline([upper, stop]).check("a", ctx);
    expect(r.verdict).toBe("flag");
    expect(r.value).toBe("a");
    expect(r.reasons).toContain("G-STOP:stop");
  });

  it("fails open when a guard throws", () => {
    expect(pipeline([boom]).check("a", makeContext()).verdict).toBe("flag");
  });

  it("fails closed when a pinned guard throws", () => {
    const pinned = defineGuard<string>("IN-07", () => {
      throw new Error("x");
    });
    expect(safeCheck(pinned, "a", makeContext(), "a").verdict).toBe("block");
  });
});

describe("pinned modes", () => {
  it("rejects non-enforce for IN-07 and OUT-09 (and their namespaces)", () => {
    expect(GuardrailsConfigSchema.safeParse({ modes: { "IN-07": "off" } }).success).toBe(false);
    expect(GuardrailsConfigSchema.safeParse({ modes: { "OUT-09.stream": "shadow" } }).success).toBe(false);
    expect(GuardrailsConfigSchema.safeParse({ modes: { "OUT-10": "shadow" } }).success).toBe(true);
  });

  it("resolves pinned > exact > base > default", () => {
    const { policy } = makeContext({}, { defaults: { mode: "shadow" }, modes: { "OUT-10": "off", "OUT-10.length": "enforce" } });
    expect(policy.modeOf("IN-07")).toBe("enforce");
    expect(policy.modeOf("OUT-09.scene")).toBe("enforce");
    expect(policy.modeOf("OUT-10.questions")).toBe("off");
    expect(policy.modeOf("OUT-10.length")).toBe("enforce");
    expect(policy.modeOf("TL-01")).toBe("shadow");
  });

  it("applies defaults", () => {
    expect(parseGuardrailsConfig().defaults.mode).toBe("enforce");
  });
});

describe("results and define helpers", () => {
  it("ranks verdicts and builds results", () => {
    expect(worstVerdict("pass", "block")).toBe("block");
    expect(worstVerdict("flag", "pass")).toBe("flag");
    expect(flagIf("x", []).verdict).toBe("pass");
    expect(flagIf("x", ["r"], { metrics: [sample("repair_rate")] }).verdict).toBe("flag");
  });

  it("lift keeps the id and rewrites one field", () => {
    const g = lift<{ t: string }, string>(upper, (o) => o.t, (o, t) => ({ ...o, t }));
    expect(g.id).toBe("G-UP");
    expect(g.check({ t: "a" }, makeContext()).value).toEqual({ t: "A" });
  });
});

describe("HoldBack", () => {
  it("withholds the last k characters and flushes them", () => {
    const h = new HoldBack(3);
    expect(h.push("ab")).toBe("");
    expect(h.push("cde")).toBe("ab");
    expect(h.flush()).toBe("cde");
    h.push("xyz!");
    h.drop();
    expect(h.flush()).toBe("");
  });
});

const forbid = (word: string, hold: number): StreamGuard => ({
  id: "S-FORBID",
  holdBack: hold,
  start: () => {
    let seen = "";
    return {
      feed(chunk) {
        seen += chunk;
        return seen.includes(word) ? block("", { reasons: ["found"] }) : pass(chunk);
      },
      end: () => pass(""),
    };
  },
});

describe("streamPipeline", () => {
  it("takes the max holdBack, never releases a blocked word and stays blocked", () => {
    const sp = streamPipeline([forbid("secreto", 8), forbid("zzz", 2)]);
    expect(sp.holdBack).toBe(8);
    const s = sp.start(makeContext());
    let out = "";
    for (const c of ["hola se", "cre", "to y mas"]) out += s.feed(c).value;
    expect(out).not.toContain("secreto");
    expect(s.feed("x").verdict).toBe("block");
    expect(s.end().verdict).toBe("block");
  });

  it("flushes held text at end when clean", () => {
    const s = streamPipeline([forbid("zzz", 5)]).start(makeContext());
    const a = s.feed("hola mundo").value;
    expect(a + s.end().value).toBe("hola mundo");
  });

  it("shadow guards never block the stream", () => {
    const ctx = makeContext({}, { modes: { "S-FORBID": "shadow" } });
    const s = streamPipeline([forbid("a", 1)]).start(ctx);
    expect(s.feed("aaa").verdict).toBe("flag");
  });
});
