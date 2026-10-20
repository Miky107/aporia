import { describe, expect, it } from "vitest";
import { ModelCatalogSchema } from "../registry/catalog-schema.js";
import { validateCatalog } from "../registry/catalog-validation.js";
import { ollamaCatalog } from "./local-ollama.js";

describe("ollamaCatalog", () => {
  it("round-trips through the catalog schema and validates clean", () => {
    const c = ollamaCatalog();
    expect(ModelCatalogSchema.safeParse(c).success).toBe(true);
    expect(validateCatalog(c)).toEqual([]);
  });

  it("defaults: local and cloud model on the local OpenAI-compatible endpoint", () => {
    const c = ollamaCatalog();
    expect(c.providers["ollama"]).toMatchObject({ adapter: "openai-compatible", baseUrlDefault: "http://localhost:11434/v1" });
    expect(c.models.map((m) => [m.id, m.privacy, m.providerModelId])).toEqual([
      ["ollama.local", "local", "llama3.2"], ["ollama.cloud", "cloud", "deepseek-v4.1-flash:cloud"],
    ]);
  });

  it("honors overrides and every tier references a defined model", () => {
    const c = ollamaCatalog({ baseUrl: "http://h:1/v1", localModel: "qwen", cloudModel: "big:cloud" });
    expect(c.providers["ollama"]?.baseUrlDefault).toBe("http://h:1/v1");
    expect(c.models.map((m) => m.providerModelId)).toEqual(["qwen", "big:cloud"]);
    expect(validateCatalog(c)).toEqual([]);
  });
});
