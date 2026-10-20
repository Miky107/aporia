import { describe, expect, it } from "vitest";
import type { ModelRequest } from "../domain/request.js";
import { ModelCatalogSchema } from "../registry/catalog-schema.js";
import { LIVE, providerOf, streamOnce } from "./live-support.js";

interface Vendor { readonly id: string; readonly keyEnv: string; readonly modelEnv: string }

/** Models must be named explicitly (APORIA_LIVE_<VENDOR>_MODEL): vendor model ids change too often to hard-code. */
const VENDORS: readonly Vendor[] = [
  { id: "anthropic", keyEnv: "ANTHROPIC_API_KEY", modelEnv: "APORIA_LIVE_ANTHROPIC_MODEL" },
  { id: "openai", keyEnv: "OPENAI_API_KEY", modelEnv: "APORIA_LIVE_OPENAI_MODEL" },
  { id: "google", keyEnv: "GOOGLE_GENERATIVE_AI_API_KEY", modelEnv: "APORIA_LIVE_GOOGLE_MODEL" },
];

const SCHEMA = {
  type: "object",
  properties: { answer: { type: "string" } },
  required: ["answer"],
  additionalProperties: false,
} as const;

const catalogFor = (v: Vendor): ReturnType<typeof ModelCatalogSchema.parse> =>
  ModelCatalogSchema.parse({ providers: { [v.id]: { adapter: v.id, options: { apiKeyRef: `env:${v.keyEnv}` } } }, tiers: {}, models: [] });

const requestFor = (model: string, over: Partial<ModelRequest>): ModelRequest => ({
  model: { modelId: model, providerModelId: model },
  system: [{ text: "You answer briefly.", cache: false }],
  messages: [{ role: "user", text: "Name the capital of France." }],
  output: { kind: "text" },
  maxOutputTokens: 512,
  reasoning: "off",
  ...over,
});

describe.skipIf(!LIVE)("cloud vendors (live)", () => {
  for (const v of VENDORS) {
    const model = process.env[v.modelEnv];
    const enabled = Boolean(process.env[v.keyEnv]) && Boolean(model);

    it.skipIf(!enabled)(`${v.id}: text streams with usage and a clean finish (pending live run)`, async () => {
      const out = await streamOnce(providerOf(catalogFor(v), v.id, `cloud-${v.id}-text`), requestFor(model ?? "", {}));
      expect(out.events.at(-1)).toEqual({ type: "finish", reason: "stop" });
      expect(out.text.toLowerCase()).toContain("paris");
      expect(out.events.some((e) => e.type === "usage")).toBe(true);
    }, 120_000);

    it.skipIf(!enabled)(`${v.id}: json-schema strategy yields valid JSON (pending live run)`, async () => {
      const req = requestFor(model ?? "", { output: { kind: "json", strategy: "json-schema", name: "Answer", schema: SCHEMA } });
      const out = await streamOnce(providerOf(catalogFor(v), v.id, `cloud-${v.id}-json`), req);
      expect(out.events.at(-1)).toEqual({ type: "finish", reason: "stop" });
      expect(JSON.parse(out.json)).toMatchObject({ answer: expect.any(String) as string });
    }, 120_000);
  }
});
