import { describe, expect, it } from "vitest";
import { bindingProblems } from "../graph/bindings.js";
import { parseGraphKinds, vocabularyProblems } from "../graph/schema.js";
import { guidanceProblems, loadGuidance } from "../guidance/load.js";
import { DEFAULT_LANG, SUPPORTED_LANGS, loadLexicons } from "../lexicons/schema.js";
import type { GeneratorContext } from "./types.js";
import { parseModels } from "../models/validate.js";
import { FIXTURE_CTX, REAL_CTX } from "../testing/contexts.js";

const kinds = (): Record<string, unknown> =>
  REAL_CTX.load("graph/kinds.yaml") as Record<string, unknown>;

describe("graph vocabulary", () => {
  it("parses the real kinds and finds no binding drift", () => {
    const parsed = parseGraphKinds(kinds());
    expect(Object.keys(parsed.nodes).length).toBeGreaterThan(5);
    expect(bindingProblems(REAL_CTX, parsed)).toEqual([]);
  });

  it("reports an edge naming an unknown node kind", () => {
    const parsed = parseGraphKinds(kinds());
    const broken = {
      ...parsed,
      edges: {
        ...parsed.edges,
        ghost: { layer: "shared" as const, from: ["nope"], to: ["concept"], description: "x" },
      },
    };
    expect(vocabularyProblems(broken).join()).toMatch(/unknown node kind "nope"/);
  });

  it("reports schema enums that drift from kinds.yaml", () => {
    const parsed = parseGraphKinds(kinds());
    const drifted = { ...parsed, masteryStates: [...parsed.masteryStates, "extra"] };
    expect(bindingProblems(REAL_CTX, drifted).join()).toMatch(/differs from graph\/kinds.yaml/);
  });

  it("rejects unknown keys", () => {
    expect(() => parseGraphKinds({ ...kinds(), surprise: 1 })).toThrow(/graph\/kinds.yaml/);
  });
});

describe("domain guidance", () => {
  it("matches the planner epistemicType enum on the real contracts", () => {
    expect(guidanceProblems(REAL_CTX, loadGuidance(REAL_CTX))).toEqual([]);
  });

  it("requires the _default fallback", () => {
    expect(loadGuidance(FIXTURE_CTX).map((g) => g.id)).toContain("_default");
  });

  it("flags a guidance file the enum does not list", () => {
    const extra = [...loadGuidance(REAL_CTX), { id: "poetic", promptVersion: 1, text: "x" }];
    expect(guidanceProblems(REAL_CTX, extra).join()).toMatch(/differs/);
  });
});

describe("lexicons", () => {
  const kinds = [
    "answer-leak",
    "figure-refs",
    "harmful",
    "hedges",
    "injection",
    "self-harm",
    "verdicts",
  ];

  it("loads every kind for every supported language", () => {
    const slots = loadLexicons(REAL_CTX)
      .map((l) => `${l.kind}/${l.lang}`)
      .sort();
    expect(slots).toEqual(
      kinds.flatMap((kind) => SUPPORTED_LANGS.map((lang) => `${kind}/${lang}`)).sort(),
    );
  });

  it("supports English first and defaults to it", () => {
    expect(SUPPORTED_LANGS).toEqual(["en", "es"]);
    expect(DEFAULT_LANG).toBe("en");
  });

  it("names each file after its id and keeps one language per file", () => {
    for (const l of loadLexicons(REAL_CTX)) expect(l.id).toBe(`${l.kind}.${l.lang}`);
  });

  it("rejects a missing language, a duplicate slot and a compound lang", () => {
    const real = loadLexicons(REAL_CTX);
    const ctxWith = (files: Record<string, unknown>): GeneratorContext => ({
      ...REAL_CTX,
      loadDir: () => files,
    });
    const asFiles = (list: readonly unknown[]): Record<string, unknown> =>
      Object.fromEntries(list.map((l) => [`${(l as { id: string }).id}.yaml`, l]));
    expect(() => loadLexicons(ctxWith(asFiles(real.filter((l) => l.id !== "hedges.en"))))).toThrow(
      /missing kind\/lang hedges\/en/,
    );
    const dup = { ...real[0], id: "answer-leak.copy" };
    expect(() => loadLexicons(ctxWith(asFiles([...real, dup])))).toThrow(/duplicate/);
    const unsupported = { ...real[0], id: "answer-leak.fr", lang: "fr" };
    expect(() => loadLexicons(ctxWith(asFiles([...real, unsupported])))).toThrow(/not supported/);
    const compound = { ...real[0], id: "answer-leak.es-en", lang: "es-en" };
    expect(() => loadLexicons(ctxWith(asFiles([...real, compound])))).toThrow(/lang/);
  });
});

describe("pricing provenance", () => {
  const model = (pricing: Record<string, unknown>): Record<string, unknown> => ({
    id: "m1",
    provider: "acme",
    providerModelId: "m1",
    tier: "economy",
    capabilities: ["text"],
    contextWindow: 1000,
    maxOutput: 100,
    structuredOutput: ["prompted"],
    reasoning: { control: "none", allowance: 0, outputFormat: "none" },
    promptCache: { kind: "none", maxMarkers: 0, minPrefixTokens: 0 },
    latency: { p50FirstTokenMs: 500 },
    privacy: "cloud",
    streaming: { supported: true, usageInStream: false },
    tools: false,
    pricing,
  });
  const doc = (pricing: Record<string, unknown>): Record<string, unknown> => ({
    version: 2,
    providers: { acme: {} },
    tiers: { economy: { degradesTo: null } },
    profiles: { default: { allowPrivacy: ["cloud"], tiers: { economy: ["m1"] } } },
    models: [model(pricing)],
  });
  const base = { input: 1, output: 2, cachedInput: 0, cacheWrite: 0 };

  it("accepts verified pricing with date and source", () => {
    expect(() =>
      parseModels(
        doc({
          ...base,
          verified: true,
          verifiedAt: "2026-10-19",
          source: "https://example.com/pricing",
        }),
      ),
    ).not.toThrow();
  });

  it("rejects verified pricing without a source", () => {
    expect(() => parseModels(doc({ ...base, verified: true }))).toThrow();
  });
});
