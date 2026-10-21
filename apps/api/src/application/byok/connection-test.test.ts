import { runtimeError, systemClock, type ModelProvider } from "@aporia/model-runtime";
import {
  createScriptedProvider,
  errorOf,
  failAttempt,
  textAttempt,
  type AttemptScript,
  type ScriptedProvider,
} from "@aporia/model-runtime/testing";
import { describe, expect, it } from "vitest";
import { byokSource, storedCredential } from "../../test-support/byok-kit.js";
import { createConnectionProber, statusOfError, statusOfEvent } from "./connection-test.js";

describe("statusOfError", () => {
  it("maps provider failures to connection statuses", () => {
    expect(statusOfError(runtimeError("auth", "bad key"), false)).toBe("auth_error");
    expect(statusOfError(runtimeError("quota", "no credit"), false)).toBe("quota");
    expect(statusOfError(runtimeError("invalid_request", "nope", { status: 404 }), false)).toBe(
      "model_not_found",
    );
    expect(
      statusOfError(runtimeError("invalid_request", "The model `x` does not exist"), false),
    ).toBe("model_not_found");
    expect(statusOfError(runtimeError("network", "ECONNRESET"), false)).toBe("network");
    expect(statusOfError(runtimeError("aborted", "stopped"), true)).toBe("network");
    expect(statusOfError(runtimeError("server", "boom"), false)).toBe("error");
  });
});

describe("statusOfEvent", () => {
  it("decides on the first output, finish or error", () => {
    expect(statusOfEvent({ type: "start" }, false)).toBeUndefined();
    expect(statusOfEvent({ type: "text-delta", text: "ok" }, false)).toBe("ok");
    expect(statusOfEvent({ type: "finish", reason: "length" }, false)).toBe("ok");
    expect(statusOfEvent({ type: "finish", reason: "aborted" }, true)).toBe("network");
    expect(statusOfEvent({ type: "finish", reason: "aborted" }, false)).toBe("error");
  });
});

const source = byokSource();

function proberWith(provider: ModelProvider | undefined, timeoutMs?: number) {
  return createConnectionProber({
    source,
    providersFor: (catalog) =>
      new Map(
        provider === undefined
          ? []
          : Object.keys(catalog.catalog.providers).map((id) => [id, provider]),
      ),
    ...(timeoutMs === undefined ? {} : { timeoutMs }),
  });
}

const scripted = (script: (call: number) => AttemptScript): ScriptedProvider =>
  createScriptedProvider({ clock: systemClock, script: (call) => script(call) });

describe("createConnectionProber", () => {
  it("probes each distinct tier model once, cheapest first, with a short request", async () => {
    const provider = scripted(() => textAttempt(["ok"]));
    expect(await proberWith(provider).probe(storedCredential("openai"))).toEqual({
      status: "ok",
      model: "gpt-5",
    });
    expect(provider.requests.map((request) => request.model.providerModelId)).toEqual([
      "gpt-5-mini",
      "gpt-5",
    ]);
    expect(provider.requests[0]?.maxOutputTokens).toBe(32);
  });

  it("stops at the first failure so a bad key costs one request", async () => {
    const provider = scripted(() => failAttempt(errorOf("auth")));
    expect(await proberWith(provider).probe(storedCredential("anthropic"))).toEqual({
      status: "auth_error",
      model: "claude-haiku-5-5",
    });
    expect(provider.calls).toBe(1);
  });

  it("probes a blocked connection again, since the learner asked for a new verdict", async () => {
    const provider = scripted(() => textAttempt(["ok"]));
    const verdict = await proberWith(provider).probe(
      storedCredential("google", { status: "auth_error" }),
    );
    expect(verdict?.status).toBe("ok");
  });

  it("reports a provider that never answers as a network failure", async () => {
    const provider = scripted(() => [{ type: "hang" }]);
    expect(await proberWith(provider, 20).probe(storedCredential("openai"))).toEqual({
      status: "network",
      model: "gpt-5-mini",
    });
  });

  it("has nothing to probe for speech providers, free-text ones without a model, or no adapter", async () => {
    const provider = scripted(() => textAttempt(["ok"]));
    expect(await proberWith(provider).probe(storedCredential("deepgram"))).toBeUndefined();
    expect(await proberWith(provider).probe(storedCredential("openrouter"))).toBeUndefined();
    expect(await proberWith(undefined).probe(storedCredential("openai"))).toBeUndefined();
    expect(provider.calls).toBe(0);
  });

  it("probes a free-text model on the learner's endpoint", async () => {
    const provider = scripted(() => textAttempt(["ok"]));
    const credential = storedCredential("openrouter", { models: { economy: "meta/llama-4" } });
    expect(await proberWith(provider).probe(credential)).toEqual({
      status: "ok",
      model: "meta/llama-4",
    });
  });
});
