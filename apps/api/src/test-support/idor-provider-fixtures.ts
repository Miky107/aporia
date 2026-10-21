// Owner-side seeding of BYOK provider connections for the IDOR test (see idor-fixtures.ts, which registers these).
// Typed structurally so this module does not import idor-fixtures.ts back.
import { randomUUID } from "node:crypto";
import type { Hono } from "hono";
import type { AppEnv } from "../http/env.js";
import { sendJson } from "./http.js";
import { OWNER_LEARNER } from "./tokens.js";

interface ProviderSeed {
  readonly params: Partial<Record<string, string>>;
  readonly body: Record<string, unknown> | undefined;
  readonly secrets: readonly string[];
}

interface ProviderFixture {
  readonly seed: (world: { readonly app: Hono<AppEnv> }) => Promise<ProviderSeed>;
}

/** An OpenAI key the owner stored (BYOK). A foreign learner has no such connection, so every call gets 404. */
export const onProviderConnection = (body?: Record<string, unknown>): ProviderFixture => ({
  seed: async (world) => {
    const secret = randomUUID();
    const stored = await sendJson(world.app, {
      method: "PUT",
      path: "/v1/settings/providers",
      body: { provider: "openai", apiKey: `sk-owner-${secret}` },
      as: OWNER_LEARNER,
    });
    if (stored.status !== 204)
      throw new Error(`seeding a provider connection answered ${String(stored.status)}`);
    return { params: { provider: "openai" }, body, secrets: [secret] };
  },
});
