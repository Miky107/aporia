import { describe, expect, it } from "vitest";

import { fetchSpy } from "../../test/fetchSpy";
import { jsonResponse } from "../../test/fakes";
import { NOW } from "../../test/fixtures";
import {
  ApiError,
  completeProviderOAuth,
  credentialBody,
  deleteConnection,
  listConnections,
  setModels,
  startProviderOAuth,
  storeCredential,
  testConnection,
} from "./api";

const KEY = "sk-web-secret-0042";

describe("models api", () => {
  it("lists connections with the session cookie", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, { items: [{ provider: "openai" }] }));
    expect(await listConnections(fetchImpl)).toEqual([{ provider: "openai" }]);
    expect(sent).toEqual([
      { url: "/api/v1/settings/providers", method: "GET", body: undefined, credentials: "include" },
    ]);
  });

  it("puts a key once and leaves out an empty endpoint", async () => {
    const { fetchImpl, sent } = fetchSpy(new Response(null, { status: 204 }));
    await storeCredential({ provider: "openai", apiKey: KEY }, fetchImpl);
    await storeCredential(
      { provider: "openai-compatible", apiKey: KEY, baseUrl: "https://llm.example.com/v1" },
      fetchImpl,
    );
    expect(sent.map((request) => [request.method, request.body])).toEqual([
      ["PUT", { provider: "openai", apiKey: KEY }],
      [
        "PUT",
        { provider: "openai-compatible", apiKey: KEY, baseUrl: "https://llm.example.com/v1" },
      ],
    ]);
  });

  it("addresses one provider for delete, models and test", async () => {
    const removed = fetchSpy(new Response(null, { status: 204 }));
    const models = fetchSpy(jsonResponse(200, { provider: "openai" }));
    const tested = fetchSpy(jsonResponse(200, { provider: "openai", status: "ok" }));
    await deleteConnection("openai-compatible", removed.fetchImpl);
    await setModels("openai", { advanced: "gpt-5", economy: null }, models.fetchImpl);
    await testConnection("openai", tested.fetchImpl);
    const sent = [...removed.sent, ...models.sent, ...tested.sent];
    expect(sent.map((request) => `${request.method} ${request.url}`)).toEqual([
      "DELETE /api/v1/settings/providers/openai-compatible",
      "PUT /api/v1/settings/providers/openai/models",
      "POST /api/v1/settings/providers/openai/test",
    ]);
    expect(sent[1]?.body).toEqual({ advanced: "gpt-5", economy: null });
  });
});

describe("models api store body follows the registry", () => {
  it("sends no key for a provider whose only method is none", () => {
    expect(credentialBody({ provider: "lmstudio", apiKey: KEY })).toEqual({ provider: "lmstudio" });
    expect(credentialBody({ provider: "ollama-local" })).toEqual({ provider: "ollama-local" });
  });

  it("sends no endpoint for none and fixed base URLs", () => {
    const url = "https://llm.example.com/v1";
    expect(credentialBody({ provider: "mistral", apiKey: KEY, baseUrl: url })).toEqual({
      provider: "mistral",
      apiKey: KEY,
    });
    expect(credentialBody({ provider: "anthropic", apiKey: KEY, baseUrl: url })).toEqual({
      provider: "anthropic",
      apiKey: KEY,
    });
  });

  it("sends an endpoint only when given for preset-editable and required base URLs", () => {
    const url = "https://ollama.example.com/v1";
    expect(credentialBody({ provider: "ollama", apiKey: KEY, baseUrl: "" })).toEqual({
      provider: "ollama",
      apiKey: KEY,
    });
    expect(credentialBody({ provider: "ollama", apiKey: KEY, baseUrl: url })).toEqual({
      provider: "ollama",
      apiKey: KEY,
      baseUrl: url,
    });
    expect(credentialBody({ provider: "lmstudio", baseUrl: "http://localhost:1234/v1" })).toEqual({
      provider: "lmstudio",
      baseUrl: "http://localhost:1234/v1",
    });
  });
});

describe("models api OAuth and errors", () => {
  it("starts and completes OAuth on the generic provider routes", async () => {
    const started = { authorizeUrl: "https://openrouter.ai/auth?x=1", state: "s1", expiresAt: NOW };
    const start = fetchSpy(jsonResponse(200, started));
    const callback = fetchSpy(jsonResponse(200, { provider: "openrouter" }));
    expect(await startProviderOAuth("openrouter", start.fetchImpl)).toEqual(started);
    await completeProviderOAuth("openrouter", { code: "c1", state: "s1" }, callback.fetchImpl);
    const sent = [...start.sent, ...callback.sent];
    expect(sent.map((request) => [request.url, request.body])).toEqual([
      ["/api/v1/settings/providers/openrouter/oauth/start", undefined],
      ["/api/v1/settings/providers/openrouter/oauth/callback", { code: "c1", state: "s1" }],
    ]);
  });

  it("throws ApiError with the status and Retry-After, never the key", async () => {
    const limited = new Response(
      JSON.stringify({ type: "https://aporia.dev/problems/rate-limited" }),
      { status: 429, headers: { "retry-after": "17" } },
    );
    const { fetchImpl } = fetchSpy(limited);
    const error = await testConnection("openai", fetchImpl).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 429, code: "rate-limited", retryAfterSeconds: 17 });
    const refused = fetchSpy(jsonResponse(422, {}));
    const stored = await storeCredential(
      { provider: "openai", apiKey: KEY },
      refused.fetchImpl,
    ).catch((caught: unknown) => caught);
    expect(String(stored)).not.toContain(KEY);
  });
});
