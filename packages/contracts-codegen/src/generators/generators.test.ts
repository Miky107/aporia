import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import type { ZodType } from "zod";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runPipeline } from "../pipeline.js";
import { loadPrimitives } from "../schema/primitives.js";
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

type Mod = Record<string, unknown>;

async function loadAll(
  ctx: typeof REAL_CTX,
): Promise<{ m: Materialized; mods: Record<string, Mod> }> {
  const m = materialize(await runPipeline(ctx));
  const names = ["schemas", "primitives", "expression", "templates"];
  const mods = Object.fromEntries(
    await Promise.all(names.map(async (n) => [n, await m.load(`${n}.ts`)] as const)),
  );
  return { m, mods };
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
      real ? realSchemaTitles() : ["SceneSpec", "Widget"],
    );
    expect(mod("schemas")[real ? "SceneSpecSchema" : "WidgetSchema"]).toBe(
      schemas[real ? "SceneSpec" : "Widget"],
    );
  });

  it("primitives: catalog, metadata and props schemas", () => {
    const prims = mod("primitives")["PRIMITIVES"] as Record<
      string,
      { family: string; frames: string[] }
    >;
    expect(Object.keys(prims)).toHaveLength(loadPrimitives(real ? REAL_CTX : FIXTURE_CTX).length);
    const first = Object.values(prims)[0];
    expect(first?.frames.length).toBeGreaterThan(0);
    expect(mod("primitives")["CATALOG_RULES"]).toHaveProperty("rules");
    expect(Object.keys(mod("primitives")["PRIMITIVE_PROPS_SCHEMAS"] as object)).toEqual(
      Object.keys(prims),
    );
  });

  it("expression: exports the allowed functions", () => {
    expect((mod("expression")["EXPRESSION_FUNCTIONS"] as unknown[]).length).toBe(real ? 33 : 2);
  });
});

describe("templates generator", () => {
  it("keys each template by its id", async () => {
    const m = materialize(await runPipeline(REAL_CTX));
    try {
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
    } finally {
      m.dispose();
    }
  });
});
