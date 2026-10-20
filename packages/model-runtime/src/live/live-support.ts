import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createAiSdkProviders } from "../adapters/aisdk/factory.js";
import type { ProviderEvent } from "../domain/events.js";
import type { ModelRequest } from "../domain/request.js";
import type { ModelProvider } from "../ports/model-provider.js";
import type { SecretStore } from "../ports/secrets.js";
import type { ModelCatalog } from "../registry/catalog-schema.js";
import { cassetteModeFromEnv, createCassetteFetch, fileCassetteIO } from "../testing/index.js";

export const LIVE = process.env["APORIA_LIVE"] === "1";

const CASSETTES = join(dirname(fileURLToPath(import.meta.url)), "cassettes");

/** `CASSETTE_MODE=record` records real traffic; otherwise an existing cassette is replayed, else the network is used. */
export function liveFetch(name: string): typeof fetch {
  const dir = join(CASSETTES, name);
  const io = fileCassetteIO(dir);
  if (cassetteModeFromEnv(process.env) === "record") return createCassetteFetch({ mode: "record", io, fetch: globalThis.fetch });
  return existsSync(dir) ? createCassetteFetch({ mode: "replay", io }) : globalThis.fetch;
}

export const envSecrets: SecretStore = {
  get: (ref) => Promise.resolve(ref.startsWith("env:") ? process.env[ref.slice(4)] : undefined),
};

export function providerOf(catalog: ModelCatalog, id: string, fetchName: string): ModelProvider {
  const provider = createAiSdkProviders(catalog, { secrets: envSecrets, fetch: liveFetch(fetchName) }).get(id);
  if (!provider) throw new Error(`catalog has no provider ${id}`);
  return provider;
}

export interface Streamed {
  readonly events: readonly ProviderEvent[];
  readonly text: string;
  readonly json: string;
  readonly reasoningChars: number;
  readonly reasoningTokens: number;
}

const joined = (events: readonly ProviderEvent[], type: "text-delta" | "json-delta"): string =>
  events.flatMap((e) => (e.type === type ? [e.text] : [])).join("");

export async function streamOnce(provider: ModelProvider, req: ModelRequest, timeoutMs = 120_000): Promise<Streamed> {
  const events: ProviderEvent[] = [];
  for await (const e of provider.stream(req, AbortSignal.timeout(timeoutMs))) events.push(e);
  return {
    events,
    text: joined(events, "text-delta"),
    json: joined(events, "json-delta"),
    reasoningChars: events.reduce((n, e) => n + (e.type === "reasoning-delta" ? e.chars : 0), 0),
    reasoningTokens: events.reduce((n, e) => n + (e.type === "usage" ? e.usage.output.reasoning : 0), 0),
  };
}
