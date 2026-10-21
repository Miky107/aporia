import type { ModelProvider, ProviderEvent } from "@aporia/model-runtime";

/** A provider that answers every request with "ok", so a connection test passes without reaching the network. */
export function okProvider(id: string): ModelProvider {
  return {
    id,
    adapter: { kind: "scripted", version: "1" },
    async *stream(): AsyncGenerator<ProviderEvent> {
      await Promise.resolve();
      yield { type: "start", modelVersion: "scripted-1" };
      yield { type: "text-delta", text: "ok" };
      yield { type: "finish", reason: "stop" };
    },
  };
}

/** BYOK providers for the test app, keyed by adapter kind: every learner connection reaches one of these. */
export const BYOK_TEST_PROVIDERS: ReadonlyMap<string, ModelProvider> = new Map(
  ["anthropic", "openai", "google", "openai-compatible"].map((id) => [id, okProvider(id)] as const),
);
