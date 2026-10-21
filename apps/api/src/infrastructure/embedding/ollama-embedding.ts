import { z } from "zod";
import { EmbeddingUnavailable, type EmbeddingModel } from "../../ports/embedding.js";

/** Ollama's OpenAI-compatible endpoint accepts at most this many inputs per request in this adapter. */
const MAX_BATCH = 64;
const DEFAULT_TIMEOUT_MS = 30_000;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface OllamaEmbeddingOptions {
  /** Base including the OpenAI-compatible prefix, for example http://ollama:11434/v1. "/embeddings" is appended. */
  readonly baseUrl: string;
  readonly model: string;
  readonly dimensions: number;
  readonly fetch?: FetchLike | undefined;
  readonly timeoutMs?: number | undefined;
}

interface Settings {
  readonly url: string;
  readonly model: string;
  readonly dimensions: number;
  readonly timeoutMs: number;
  readonly fetch: FetchLike;
}

const EmbeddingsBody = z.object({
  data: z.array(
    z.object({ index: z.number().int().nonnegative(), embedding: z.array(z.number()) }),
  ),
});

/** Embeddings through Ollama's OpenAI-compatible /embeddings endpoint (ADR-042). */
export function createOllamaEmbeddingModel(options: OllamaEmbeddingOptions): EmbeddingModel {
  const settings: Settings = {
    url: `${options.baseUrl.replace(/\/+$/u, "")}/embeddings`,
    model: options.model,
    dimensions: options.dimensions,
    timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    fetch: options.fetch ?? fetch,
  };
  return {
    model: options.model,
    dimensions: options.dimensions,
    embed: async (inputs, signal) => {
      const vectors: Float32Array[] = [];
      for (let start = 0; start < inputs.length; start += MAX_BATCH) {
        const batch = inputs.slice(start, start + MAX_BATCH);
        vectors.push(...(await requestBatch(settings, batch, signal)));
      }
      return vectors;
    },
  };
}

async function requestBatch(
  settings: Settings,
  inputs: readonly string[],
  signal: AbortSignal | undefined,
): Promise<Float32Array[]> {
  const timeout = AbortSignal.timeout(settings.timeoutMs);
  const response = await send(
    settings,
    inputs,
    signal ? AbortSignal.any([signal, timeout]) : timeout,
  );
  if (!response.ok) {
    // The body is deliberately left out of the message: it may echo request text or engine internals.
    throw new EmbeddingUnavailable(`embedding backend answered HTTP ${String(response.status)}`);
  }
  const body = await readJson(response);
  const parsed = EmbeddingsBody.safeParse(body);
  if (!parsed.success) {
    throw invalidResponse("body does not match the embeddings schema");
  }
  return toVectors(parsed.data.data, inputs.length, settings.dimensions);
}

async function send(
  settings: Settings,
  inputs: readonly string[],
  signal: AbortSignal,
): Promise<Response> {
  try {
    return await settings.fetch(settings.url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ model: settings.model, input: inputs }),
      signal,
    });
  } catch {
    throw new EmbeddingUnavailable("embedding backend is unreachable or timed out");
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw invalidResponse("body is not valid JSON");
  }
}

// Orders items by index and checks they cover 0..count-1 exactly once, then checks each vector's width and values.
function toVectors(
  data: readonly { index: number; embedding: readonly number[] }[],
  count: number,
  dimensions: number,
): Float32Array[] {
  const sorted = [...data].sort((a, b) => a.index - b.index);
  if (sorted.length !== count || sorted.some((item, position) => item.index !== position)) {
    throw invalidResponse("item count or indices do not match the request");
  }
  return sorted.map((item) => {
    if (item.embedding.length !== dimensions) {
      throw invalidResponse(
        `vector has ${String(item.embedding.length)} dimensions, expected ${String(dimensions)}`,
      );
    }
    if (!item.embedding.every((value) => Number.isFinite(value))) {
      throw invalidResponse("vector contains a non-finite value");
    }
    return Float32Array.from(item.embedding);
  });
}

function invalidResponse(reason: string): EmbeddingUnavailable {
  return new EmbeddingUnavailable(`embedding backend returned an invalid response: ${reason}`);
}
