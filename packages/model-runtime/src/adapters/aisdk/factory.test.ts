import { describe, expect, it } from "vitest";
import { ModelCatalogSchema, type ModelCatalog } from "../../registry/catalog-schema.js";
import type { SecretStore } from "../../ports/secrets.js";
import type { ProviderEvent } from "../../domain/events.js";
import type { ModelRequest } from "../../domain/request.js";
import { createAiSdkProviders } from "./factory.js";
import { SCHEMA, collect, makeRequest } from "./test-fixtures.js";

interface Captured { readonly url: string; readonly headers: Headers; readonly body: Record<string, unknown> }

const chunk = (delta: Record<string, unknown>, finish: string | null = null, usage?: unknown): string =>
  `data: ${JSON.stringify({ id: "c1", model: "m", choices: [{ index: 0, delta, finish_reason: finish }], ...(usage ? { usage } : {}) })}\n\n`;

const SSE_TEXT = [
  chunk({ role: "assistant", content: "" }), chunk({ content: '{"a":"x"}' }), chunk({}, "stop"),
  `data: ${JSON.stringify({ id: "c1", model: "m", choices: [], usage: { prompt_tokens: 7, completion_tokens: 3 } })}\n\n`, "data: [DONE]\n\n",
].join("");

const SSE_TOOL = [
  chunk({ role: "assistant", tool_calls: [{ index: 0, id: "call_1", type: "function", function: { name: "Out", arguments: "" } }] }),
  chunk({ tool_calls: [{ index: 0, function: { arguments: '{"a":' } }] }), chunk({ tool_calls: [{ index: 0, function: { arguments: '"x"}' } }] }),
  chunk({}, "tool_calls"), "data: [DONE]\n\n",
].join("");

function fakeFetch(sse: string): { fetch: typeof fetch; calls: Captured[] } {
  const calls: Captured[] = [];
  const f: typeof fetch = (input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    const raw = init?.body;
    calls.push({ url, headers: new Headers(init?.headers), body: JSON.parse(typeof raw === "string" ? raw : "{}") as Record<string, unknown> });
    return Promise.resolve(new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } }));
  };
  return { fetch: f, calls };
}

const catalog = (options?: Record<string, unknown>, inline = false): ModelCatalog =>
  ModelCatalogSchema.parse({
    providers: {
      ollama: { adapter: "openai-compatible", baseUrlDefault: "http://localhost:11434/v1", ...(options ? { options } : {}) },
      mystery: { adapter: "does-not-exist" },
    },
    tiers: {},
    models: [{
      id: "ollama.m", provider: "ollama", providerModelId: "think-model", capabilities: [], costTier: "economy", contextWindow: 1000, privacy: "local",
      pricing: { currency: "USD", inputPerMTok: null, outputPerMTok: null, cacheReadPerMTok: null, cacheWritePerMTok: null },
      features: {
        structuredOutput: { jsonSchema: "loose", jsonObject: true }, tools: { calling: true, forcedChoice: true },
        reasoning: { mode: "optional", controllable: true, format: inline ? "inline-think-tags" : "channel" },
        promptCache: { kind: "none", maxMarkers: 0, minPrefixTokens: 0 }, streaming: { usageInStream: true }, maxOutputTokens: 100, p50FirstTokenMs: 1,
      },
    }],
  });

type AskedSecrets = SecretStore & { readonly asked: string[] };

const secretsOf = (values: Record<string, string>): AskedSecrets => {
  const asked: string[] = [];
  return { asked, get: (ref) => { asked.push(ref); return Promise.resolve(values[ref]); } };
};

const jsonReq = (strategy: "json-schema" | "forced-tool" | "json-object", over: Partial<ModelRequest> = {}): ModelRequest =>
  makeRequest({ model: { modelId: "ollama.m", providerModelId: "think-model" }, output: { kind: "json", strategy, name: "Out", schema: SCHEMA }, ...over });

async function run(f: ReturnType<typeof fakeFetch>, req: ModelRequest, cat = catalog(), secrets: SecretStore = secretsOf({})): Promise<ProviderEvent[]> {
  const provider = createAiSdkProviders(cat, { secrets, fetch: f.fetch }).get("ollama");
  if (!provider) throw new Error("no provider");
  return collect(provider.stream(req, new AbortController().signal));
}

describe("createAiSdkProviders", () => {
  it("skips unknown adapter kinds", () => {
    const map = createAiSdkProviders(catalog(), { secrets: secretsOf({}) });
    expect([...map.keys()]).toEqual(["ollama"]);
    expect(map.get("ollama")?.adapter.kind).toBe("aisdk");
  });

  it("sends reasoning_effort 'none' at the body top level when reasoning is off", async () => {
    const f = fakeFetch(SSE_TEXT);
    await run(f, jsonReq("json-schema", { reasoning: "off" }));
    expect(f.calls[0]?.url).toBe("http://localhost:11434/v1/chat/completions");
    expect(f.calls[0]?.body["reasoning_effort"]).toBe("none");
    expect(f.calls[0]?.body).not.toHaveProperty("think");
  });

  it("does not send reasoning_effort when reasoning is default", async () => {
    const f = fakeFetch(SSE_TEXT);
    await run(f, jsonReq("json-schema"));
    expect(f.calls[0]?.body).not.toHaveProperty("reasoning_effort");
  });

  it("json-schema -> response_format json_schema; events carry JSON and usage", async () => {
    const f = fakeFetch(SSE_TEXT);
    const events = await run(f, jsonReq("json-schema"));
    expect(f.calls[0]?.body["response_format"]).toMatchObject({ type: "json_schema", json_schema: { name: "Out" } });
    expect(f.calls[0]?.body["stream"]).toBe(true);
    expect(f.calls[0]?.body["stream_options"]).toEqual({ include_usage: true });
    const json = events.filter((e) => e.type === "json-delta").map((e) => e.text).join("");
    expect(json).toBe('{"a":"x"}');
    expect(events).toContainEqual({ type: "usage", usage: { input: { noCache: 7, cacheRead: 0, cacheWrite: 0 }, output: { visible: 3, reasoning: 0 } } });
    expect(events.at(-1)).toEqual({ type: "finish", reason: "stop" });
  });

  it("json-object -> response_format json_object", async () => {
    const f = fakeFetch(SSE_TEXT);
    await run(f, jsonReq("json-object"));
    expect(f.calls[0]?.body["response_format"]).toEqual({ type: "json_object" });
  });

  it("forced-tool -> tools + tool_choice and the arguments stream as json-delta", async () => {
    const f = fakeFetch(SSE_TOOL);
    const events = await run(f, jsonReq("forced-tool", { reasoning: "off" }));
    const body = f.calls[0]?.body;
    expect(body?.["tool_choice"]).toEqual({ type: "function", function: { name: "Out" } });
    expect(body?.["tools"]).toMatchObject([{ type: "function", function: { name: "Out" } }]);
    expect(body).not.toHaveProperty("response_format");
    expect(body?.["reasoning_effort"]).toBe("none");
    expect(events.filter((e) => e.type === "json-delta").map((e) => e.text).join("")).toBe('{"a":"x"}');
    expect(events.at(-1)).toEqual({ type: "finish", reason: "stop" });
  });

  it("strips inline think tags for models flagged inline-think-tags", async () => {
    const f = fakeFetch([chunk({ content: "<think>plan</think>ans" }), chunk({}, "stop"), "data: [DONE]\n\n"].join(""));
    const events = await run(f, makeRequest({ model: { modelId: "ollama.m", providerModelId: "think-model" } }), catalog(undefined, true));
    expect(events).toContainEqual({ type: "reasoning-delta", chars: 4 });
    expect(events.filter((e) => e.type === "text-delta").map((e) => e.text).join("")).toBe("ans");
  });

});

describe("createAiSdkProviders secrets and errors", () => {
  it("resolves secrets lazily via apiKeyRef and sends the bearer token", async () => {
    const secrets = secretsOf({ "env:OLLAMA_KEY": "sk-secret" });
    const f = fakeFetch(SSE_TEXT);
    const map = createAiSdkProviders(catalog({ apiKeyRef: "env:OLLAMA_KEY" }), { secrets, fetch: f.fetch });
    expect(secrets.asked).toEqual([]);
    const provider = map.get("ollama");
    if (!provider) throw new Error("no provider");
    await collect(provider.stream(makeRequest(), new AbortController().signal));
    expect(secrets.asked).toEqual(["env:OLLAMA_KEY"]);
    expect(f.calls[0]?.headers.get("authorization")).toBe("Bearer sk-secret");
  });

  it("does not consult secrets without apiKeyRef", async () => {
    const secrets = secretsOf({});
    const f = fakeFetch(SSE_TEXT);
    await run(f, makeRequest(), catalog(), secrets);
    expect(secrets.asked).toEqual([]);
    expect(f.calls[0]?.headers.get("authorization")).toBeNull();
  });

  it("a failing secret store yields an error event, not a throw", async () => {
    const secrets: SecretStore = { get: () => Promise.reject(new Error("vault down")) };
    const f = fakeFetch(SSE_TEXT);
    const events = await run(f, makeRequest(), catalog({ apiKeyRef: "x" }), secrets);
    expect(events).toMatchObject([{ type: "error", error: { message: "vault down" } }]);
    expect(f.calls).toHaveLength(0);
  });

  it("HTTP errors from the server surface as classified error events", async () => {
    const f: ReturnType<typeof fakeFetch> = {
      calls: [],
      fetch: () => Promise.resolve(new Response('{"error":{"message":"slow down"}}', { status: 429, headers: { "retry-after": "3" } })),
    };
    const events = await run(f, makeRequest());
    expect(events).toMatchObject([{ type: "error", error: { kind: "rate_limit", retryable: true, status: 429, retryAfterMs: 3000 } }]);
  });
});
