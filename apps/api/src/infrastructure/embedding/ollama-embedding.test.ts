import { afterEach, describe, expect, it, vi } from "vitest";
import { EmbeddingUnavailable } from "../../ports/embedding.js";
import { createOllamaEmbeddingModel } from "./ollama-embedding.js";

interface EmbedRequest {
  readonly model: string;
  readonly input: string[];
}

interface Call {
  readonly url: string;
  readonly body: EmbedRequest;
  readonly signal: AbortSignal | undefined;
}

type Responder = (inputs: string[]) => Response;

const BASE_URL = "http://ollama.test/v1/";
const DIMENSIONS = 4;

// Each vector encodes its input's length in slot 0, so tests can tell which input a returned vector belongs to.
function vectorFor(text: string, dimensions: number): number[] {
  return Array.from({ length: dimensions }, (_, i) => (i === 0 ? text.length : 0));
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

// Answers like Ollama, but returns the items reversed so the adapter must order them by index.
function okResponder(dimensions: number): Responder {
  return (inputs) =>
    jsonResponse({
      object: "list",
      data: inputs
        .map((text, index) => ({
          object: "embedding",
          index,
          embedding: vectorFor(text, dimensions),
        }))
        .reverse(),
    });
}

function jsonBody(init: RequestInit | undefined): string {
  if (typeof init?.body !== "string") {
    throw new Error("expected a string request body");
  }
  return init.body;
}

function recordingFetch(calls: Call[], respond: Responder) {
  return (url: string, init?: RequestInit): Promise<Response> => {
    const body = JSON.parse(jsonBody(init)) as EmbedRequest;
    calls.push({ url, body, signal: init?.signal ?? undefined });
    return Promise.resolve(respond(body.input));
  };
}

const abortError = (): DOMException => new DOMException("The operation was aborted", "AbortError");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createOllamaEmbeddingModel: success and batching", () => {
  it("posts to /embeddings under the base URL and returns vectors in input order", async () => {
    const calls: Call[] = [];
    const model = createOllamaEmbeddingModel({
      baseUrl: BASE_URL,
      model: "nomic-embed",
      dimensions: DIMENSIONS,
      fetch: recordingFetch(calls, okResponder(DIMENSIONS)),
    });
    const vectors = await model.embed(["alpha", "be", "gamma!"]);
    expect(model.model).toBe("nomic-embed");
    expect(model.dimensions).toBe(DIMENSIONS);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("http://ollama.test/v1/embeddings");
    expect(calls[0]?.body).toEqual({ model: "nomic-embed", input: ["alpha", "be", "gamma!"] });
    expect(vectors.map((vector) => vector[0])).toEqual([5, 2, 6]);
    expect(vectors.every((vector) => vector.length === DIMENSIONS)).toBe(true);
  });

  it("returns nothing and does not call the backend for empty input", async () => {
    const calls: Call[] = [];
    const model = createOllamaEmbeddingModel({
      baseUrl: BASE_URL,
      model: "m",
      dimensions: DIMENSIONS,
      fetch: recordingFetch(calls, okResponder(DIMENSIONS)),
    });
    expect(await model.embed([])).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("sends at most 64 inputs per request and keeps the order across batches", async () => {
    const calls: Call[] = [];
    const model = createOllamaEmbeddingModel({
      baseUrl: BASE_URL,
      model: "m",
      dimensions: DIMENSIONS,
      fetch: recordingFetch(calls, okResponder(DIMENSIONS)),
    });
    const inputs = Array.from({ length: 130 }, (_, i) => "x".repeat(i + 1));
    const vectors = await model.embed(inputs);
    expect(calls.map((call) => call.body.input.length)).toEqual([64, 64, 2]);
    expect(vectors).toHaveLength(130);
    expect(vectors[64]?.[0]).toBe(65);
    expect(vectors[129]?.[0]).toBe(130);
  });
});

describe("createOllamaEmbeddingModel: invalid responses", () => {
  const modelWith = (respond: Responder) =>
    createOllamaEmbeddingModel({
      baseUrl: BASE_URL,
      model: "m",
      dimensions: DIMENSIONS,
      fetch: recordingFetch([], respond),
    });

  it("rejects a vector whose width differs from the configured dimensions", async () => {
    const model = modelWith(() => jsonResponse({ data: [{ index: 0, embedding: [1, 2, 3] }] }));
    await expect(model.embed(["a"])).rejects.toThrow(EmbeddingUnavailable);
  });

  it("rejects when fewer items come back than were sent", async () => {
    const model = modelWith(() => jsonResponse({ data: [{ index: 0, embedding: [1, 2, 3, 4] }] }));
    await expect(model.embed(["a", "b"])).rejects.toThrow(EmbeddingUnavailable);
  });

  it("rejects repeated indices", async () => {
    const item = { index: 0, embedding: [1, 2, 3, 4] };
    const model = modelWith(() => jsonResponse({ data: [item, item] }));
    await expect(model.embed(["a", "b"])).rejects.toThrow(EmbeddingUnavailable);
  });

  it("rejects a non-finite value", async () => {
    // 1e400 is not representable and parses to Infinity.
    const raw = new Response('{"data":[{"index":0,"embedding":[1e400,0,0,0]}]}', { status: 200 });
    const model = modelWith(() => raw);
    await expect(model.embed(["a"])).rejects.toThrow(EmbeddingUnavailable);
  });

  it("rejects a body that does not match the schema", async () => {
    const model = modelWith(() => jsonResponse({ unexpected: true }));
    await expect(model.embed(["a"])).rejects.toThrow(EmbeddingUnavailable);
  });

  it("rejects a body that is not JSON", async () => {
    const model = modelWith(() => new Response("not json", { status: 200 }));
    await expect(model.embed(["a"])).rejects.toThrow(EmbeddingUnavailable);
  });

  it("rejects a non-2xx status and reports only the code, never the body", async () => {
    const model = modelWith(() => new Response("secret-engine-detail", { status: 503 }));
    const error = await model.embed(["a"]).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(EmbeddingUnavailable);
    expect((error as Error).message).toContain("503");
    expect((error as Error).message).not.toContain("secret");
  });
});

describe("createOllamaEmbeddingModel: transport, timeout and cancellation", () => {
  it("rejects with EmbeddingUnavailable when the connection fails", async () => {
    const model = createOllamaEmbeddingModel({
      baseUrl: BASE_URL,
      model: "m",
      dimensions: DIMENSIONS,
      fetch: () => Promise.reject(new TypeError("fetch failed")),
    });
    await expect(model.embed(["a"])).rejects.toThrow(EmbeddingUnavailable);
  });

  it("rejects with EmbeddingUnavailable when the request is aborted by the timeout", async () => {
    const model = createOllamaEmbeddingModel({
      baseUrl: BASE_URL,
      model: "m",
      dimensions: DIMENSIONS,
      fetch: () => Promise.reject(abortError()),
    });
    await expect(model.embed(["a"])).rejects.toThrow(EmbeddingUnavailable);
  });

  it("applies a 30 second timeout by default and the configured one otherwise", async () => {
    const spy = vi.spyOn(AbortSignal, "timeout");
    const respond = okResponder(DIMENSIONS);
    await createOllamaEmbeddingModel({
      baseUrl: BASE_URL,
      model: "m",
      dimensions: DIMENSIONS,
      fetch: recordingFetch([], respond),
    }).embed(["a"]);
    expect(spy).toHaveBeenLastCalledWith(30_000);
    await createOllamaEmbeddingModel({
      baseUrl: BASE_URL,
      model: "m",
      dimensions: DIMENSIONS,
      timeoutMs: 5_000,
      fetch: recordingFetch([], respond),
    }).embed(["a"]);
    expect(spy).toHaveBeenLastCalledWith(5_000);
  });

  it("passes the caller's abort signal to fetch and fails when it is already aborted", async () => {
    const calls: Call[] = [];
    const controller = new AbortController();
    controller.abort();
    const model = createOllamaEmbeddingModel({
      baseUrl: BASE_URL,
      model: "m",
      dimensions: DIMENSIONS,
      fetch: (url, init) => {
        calls.push({ url, body: { model: "m", input: [] }, signal: init?.signal ?? undefined });
        return Promise.reject(abortError());
      },
    });
    await expect(model.embed(["a"], controller.signal)).rejects.toThrow(EmbeddingUnavailable);
    expect(calls[0]?.signal?.aborted).toBe(true);
  });
});
