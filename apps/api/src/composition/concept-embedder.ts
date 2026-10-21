import { EMBEDDING_DIMENSIONS } from "@aporia/db";
import type { AppConfig } from "../config.js";
import { createOllamaEmbeddingModel } from "../infrastructure/embedding/ollama-embedding.js";
import type { EmbeddingModel } from "../ports/embedding.js";

/**
 * The embedding model behind concept suggestions. It is served by the OpenAI-compatible backend, so without a base URL
 * there is no backend and the suggestion pipeline records nothing. Never the materials fake: that one is for tests.
 */
export function conceptEmbedderOf(
  config: Pick<AppConfig, "APORIA_OPENAI_COMPATIBLE_BASE_URL" | "APORIA_EMBEDDING_MODEL">,
): EmbeddingModel | null {
  const baseUrl = config.APORIA_OPENAI_COMPATIBLE_BASE_URL;
  if (baseUrl === undefined) return null;
  return createOllamaEmbeddingModel({
    baseUrl,
    model: config.APORIA_EMBEDDING_MODEL,
    dimensions: EMBEDDING_DIMENSIONS,
  });
}
