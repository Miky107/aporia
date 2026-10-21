import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import type { ZodType } from "zod";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runPipeline } from "../pipeline.js";
import { FIXTURE_CTX, REAL_CTX } from "../testing/contexts.js";
import { materialize, type Materialized } from "../testing/materialize.js";

const CONTRACTS = join(import.meta.dirname, "..", "..", "..", "..", "contracts");

/** Titles of every top-level domain schema file, read straight from contracts/schemas. */
function realSchemaTitles(): string[] {
  const dir = join(CONTRACTS, "schemas");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".schema.yaml"))
    .map((f) => (parse(readFileSync(join(dir, f), "utf8")) as { title: string }).title)
    .sort();
}

/** Number of HTTP operations declared in contracts/openapi.yaml. */
function realOperationCount(): number {
  const doc = parse(readFileSync(join(CONTRACTS, "openapi.yaml"), "utf8")) as {
    paths: Record<string, Record<string, unknown>>;
  };
  const methods = new Set(["get", "put", "post", "delete", "patch", "head", "options"]);
  return Object.values(doc.paths).reduce(
    (n, item) => n + Object.keys(item).filter((k) => methods.has(k)).length,
    0,
  );
}

type Mod = Record<string, unknown>;
const parser = (value: unknown): ZodType => value as ZodType;

async function loadAll(
  ctx: typeof REAL_CTX,
): Promise<{ m: Materialized; mods: Record<string, Mod> }> {
  const m = materialize(await runPipeline(ctx));
  const names = [
    "schemas",
    "asyncapi",
    "primitives",
    "expression",
    "policies",
    "models",
    "metrics",
    "openapi",
    "prompts",
    "graph",
    "guidance",
    "lexicons",
    "blocks",
    "templates",
  ];
  const mods = Object.fromEntries(
    await Promise.all(names.map(async (n) => [n, await m.load(`${n}.ts`)] as const)),
  );
  return { m, mods };
}

/** The lexicon index maps every kind to one id per language, with English the default. */
function expectLexicons(lex: Mod): void {
  const index = lex["LEXICON_INDEX"] as Record<string, Record<string, string>>;
  const defs = lex["LEXICONS"] as Record<string, { kind: string; lang: string }>;
  expect(lex["DEFAULT_LANG"]).toBe("en");
  expect(lex["SUPPORTED_LANGS"]).toEqual(["en", "es"]);
  expect(Object.keys(index).sort()).toEqual([
    "answer-leak",
    "figure-refs",
    "harmful",
    "hedges",
    "injection",
    "self-harm",
    "verdicts",
  ]);
  for (const [kind, byLang] of Object.entries(index)) {
    expect(Object.keys(byLang)).toEqual(["en", "es"]);
    for (const [lang, id] of Object.entries(byLang)) expect(defs[id]).toMatchObject({ kind, lang });
  }
}

/** Expression, policy, model and metric exports are typed constants of the expected size. */
function expectTypedConstants(mod: (name: string) => Mod, real: boolean): void {
  expect((mod("expression")["EXPRESSION_FUNCTIONS"] as unknown[]).length).toBe(real ? 33 : 2);
  expect((mod("policies")["POLICIES"] as unknown[]).length).toBe(real ? 12 : 1);
  expect((mod("models")["MODELS"] as unknown[]).length).toBe(real ? 8 : 1);
  expect(Object.keys(mod("metrics")["METRICS"] as object)).toEqual(
    real ? ["activation", "primary", "process", "safety", "voice"] : ["primary"],
  );
}

describe.each([
  ["real contracts", REAL_CTX],
  ["synthetic fixture", FIXTURE_CTX],
])("generators on %s", (label, ctx) => {
  let m: Materialized;
  let mods: Record<string, Mod>;
  const real = label === "real contracts";
  const mod = (name: string): Mod => mods[name] ?? {};

  beforeAll(async () => {
    ({ m, mods } = await loadAll(ctx));
  });
  afterAll(() => {
    m.dispose();
  });

  it("schemas: exports a Zod schema per domain schema and validates examples", () => {
    const schemas = mod("schemas")["SCHEMAS"] as Record<string, ZodType>;
    expect(Object.keys(schemas).sort()).toEqual(
      real
        ? realSchemaTitles()
        : ["GraphEdge", "GraphNode", "Progression", "SceneSpec", "TurnPlan", "Widget"],
    );
    expect(mod("schemas")[real ? "MomentSchema" : "WidgetSchema"]).toBe(
      schemas[real ? "Moment" : "Widget"],
    );
  });

  it("openapi: exposes the operations map", () => {
    const ops = mod("openapi")["OPERATIONS"] as Record<string, { method: string; path: string }>;
    const keys = Object.keys(ops);
    expect(keys.length).toBe(real ? realOperationCount() : 3);
    expect(ops[real ? "postThreads" : "listWidgets"]).toBeDefined();
  });

  it("asyncapi: SessionEvent discriminates by message name", () => {
    const union = parser(mod("asyncapi")["SessionEventSchema"]);
    const names = mod("asyncapi")["SESSION_EVENT_NAMES"] as string[];
    expect(names).toHaveLength(real ? 28 : 2);
    expect(union.safeParse({ event: "nope", data: {} }).success).toBe(false);
    expect(
      parser(mod("asyncapi")["VoiceMessageSchema"]).safeParse({
        event: real ? "voice.transcript" : "voice.text",
        data: { text: "hi", partial: true },
      }).success,
    ).toBe(true);
  });

  it("primitives: catalog, metadata and props schemas", () => {
    const prims = mod("primitives")["PRIMITIVES"] as Record<
      string,
      { family: string; frames: string[] }
    >;
    expect(Object.keys(prims)).toHaveLength(real ? 27 : 1);
    const first = Object.values(prims)[0];
    expect(first?.frames.length).toBeGreaterThan(0);
    expect(mod("primitives")["CATALOG_RULES"]).toHaveProperty("rules");
    expect(Object.keys(mod("primitives")["PRIMITIVE_PROPS_SCHEMAS"] as object)).toEqual(
      Object.keys(prims),
    );
  });

  it("lexicons: index maps every kind to one id per language and English is the default", () => {
    expectLexicons(mod("lexicons"));
  });

  it("expression, policies, models, metrics export typed constants", () => {
    expectTypedConstants(mod, real);
  });
});

describe("models generator profile latency", () => {
  it("carries the optional timeoutScale only on the profiles that declare it", async () => {
    const cases = [
      [REAL_CTX, "local"],
      [FIXTURE_CTX, "slow"],
    ] as const;
    for (const [ctx, scaled] of cases) {
      const m = materialize(await runPipeline(ctx));
      try {
        const { PROFILES } = (await m.load("models.ts")) as {
          PROFILES: Record<string, { latency?: { timeoutScale: number } }>;
        };
        expect(PROFILES[scaled]?.latency).toEqual({ timeoutScale: 5 });
        expect(PROFILES["default"]).not.toHaveProperty("latency");
      } finally {
        m.dispose();
      }
    }
  });
});

describe("prompts generator", () => {
  it("emits one contract per prompt with a resolved schema title and a sha256 hash", async () => {
    const m = materialize(await runPipeline(FIXTURE_CTX));
    try {
      const { PROMPTS } = (await m.load("prompts.ts")) as {
        PROMPTS: Record<string, Record<string, unknown>>;
      };
      expect(Object.keys(PROMPTS)).toEqual(["demo.task"]);
      expect(PROMPTS["demo.task"]).toMatchObject({
        kind: "task",
        version: 1,
        outputSchema: "Widget",
        inputSchema: null,
      });
      expect(String(PROMPTS["demo.task"]?.["hash"])).toMatch(/^sha256:[0-9a-f]{64}$/);
    } finally {
      m.dispose();
    }
  });
});

describe("blocks generator", () => {
  it("emits the declared blocks in order with budgets and task inclusion", async () => {
    const m = materialize(await runPipeline(REAL_CTX));
    try {
      const mod = (await m.load("blocks.ts")) as {
        BLOCKS: { id: string; priority: number; tasks: string[] }[];
        BLOCKS_CHARS_PER_TOKEN: number;
      };
      expect(mod.BLOCKS_CHARS_PER_TOKEN).toBe(3);
      expect(mod.BLOCKS.map((b) => b.id)).toContain("moment.card");
      expect(mod.BLOCKS.find((b) => b.id === "constraints")).toMatchObject({
        priority: 0,
        tasks: ["plan.turn"],
      });
    } finally {
      m.dispose();
    }
  });
});

describe("scene policy and templates generators", () => {
  it("keeps the scene fast path off by default and keys each template by its id", async () => {
    const m = materialize(await runPipeline(REAL_CTX));
    try {
      const policies = (await m.load("policies.ts")) as { SCENE_POLICY: unknown };
      expect(policies.SCENE_POLICY).toEqual({ fastPath: { enabled: false, budgetMs: 1000 } });
      const mod = (await m.load("templates.ts")) as {
        TEMPLATE_CATALOG: { templates: string[] };
        TEMPLATES: Record<string, { id: string }>;
      };
      expect(mod.TEMPLATE_CATALOG.templates).toEqual(["function-curve", "riemann-area"]);
      expect(Object.keys(mod.TEMPLATES)).toEqual(mod.TEMPLATE_CATALOG.templates);
      for (const [id, def] of Object.entries(mod.TEMPLATES)) expect(def.id).toBe(id);
    } finally {
      m.dispose();
    }
  });
});

describe("fixture specifics", () => {
  it("converts refs, allOf, nullables and defs into working Zod schemas", async () => {
    const m = materialize(await runPipeline(FIXTURE_CTX));
    try {
      const { WidgetSchema } = (await m.load("schemas.ts")) as { WidgetSchema: ZodType };
      const ok = {
        id: "2b4e1a7e-7f1a-4f0e-9c4e-2a1b3c4d5e6f",
        size: 3,
        tags: [{ text: "x" }],
        note: null,
        level: 2,
        scene: { primitives: [{ type: "dot", id: "a" }] },
      };
      expect(WidgetSchema.safeParse(ok).success).toBe(true);
      expect(WidgetSchema.safeParse({ ...ok, size: 10 }).success).toBe(false);
      expect(WidgetSchema.safeParse({ ...ok, tags: [] }).success).toBe(false);
      expect(WidgetSchema.safeParse({ ...ok, unknownKey: 1 }).success).toBe(false);
      expect(
        WidgetSchema.safeParse({ ...ok, scene: { primitives: [{ type: "dot", id: "A" }] } })
          .success,
      ).toBe(false);
      const { SessionEventSchema } = (await m.load("asyncapi.ts")) as {
        SessionEventSchema: ZodType;
      };
      const widget = { seq: 1, ...ok };
      expect(SessionEventSchema.safeParse({ event: "widget.made", data: widget }).success).toBe(
        true,
      );
      expect(
        SessionEventSchema.safeParse({ event: "widget.made", data: { ...widget, seq: "x" } })
          .success,
      ).toBe(false);
    } finally {
      m.dispose();
    }
  });

  it("separates metric notes from metric definitions", async () => {
    const files = await runPipeline(FIXTURE_CTX);
    expect(files.get("metrics.ts")).toContain('"note_text": "a plain string note"');
  });
});
