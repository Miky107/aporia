import type { ModelRuntime } from "@aporia/model-runtime";
import { describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import { byokSource, manualClock, memoryVault } from "../../test-support/byok-kit.js";
import type { CredentialVault } from "../../ports/credential-vault.js";
import type { Logger } from "../../ports/observability.js";
import type { UserCatalog } from "./user-catalog.js";
import { createUserRuntimes } from "./user-runtimes.js";

const CACHE_MS = 30_000;

interface Harness {
  readonly vault: CredentialVault;
  readonly clock: ReturnType<typeof manualClock>;
  readonly built: UserCatalog[];
  readonly lists: { count: number };
}

function harness(vault: CredentialVault = memoryVault()): Harness {
  const lists = { count: 0 };
  const counting: CredentialVault = {
    ...vault,
    list: (ownerId) => {
      lists.count += 1;
      return vault.list(ownerId);
    },
  };
  return { vault: counting, clock: manualClock(), built: [], lists };
}

function runtimesOf(h: Harness, logger: Logger = silentLogger) {
  return createUserRuntimes({
    vault: h.vault,
    source: byokSource(),
    build: (catalog) => {
      h.built.push(catalog);
      return {} as ModelRuntime;
    },
    clock: h.clock,
    logger,
    cacheMs: CACHE_MS,
    cloudFallback: false,
    owner: () => "learner-1",
  });
}

describe("createUserRuntimes resolve", () => {
  it("resolves nothing for a learner without a text connection, so they run on Cloud", async () => {
    const h = harness();
    await h.vault.put("learner-1", {
      provider: "deepgram",
      apiKey: "dg-key-0001",
      baseUrl: undefined,
    });
    expect(await runtimesOf(h).resolve("learner-1")).toBeUndefined();
  });

  it("builds a runtime over the learner's own catalog and reuses it while nothing changes", async () => {
    const h = harness();
    await h.vault.put("learner-1", {
      provider: "openai",
      apiKey: "sk-openai-0001",
      baseUrl: undefined,
    });
    const runtimes = runtimesOf(h);
    const first = await runtimes.resolve("learner-1");
    h.clock.advance(CACHE_MS + 1);
    const second = await runtimes.resolve("learner-1");
    expect(first?.keys).toEqual(["sk-openai-0001"]);
    expect(second).toBe(first);
    expect(h.built).toHaveLength(1);
    expect(h.lists.count).toBe(2);
  });

  it("reads the vault once per cache window and again after invalidate", async () => {
    const h = harness();
    await h.vault.put("learner-1", {
      provider: "openai",
      apiKey: "sk-openai-0001",
      baseUrl: undefined,
    });
    const runtimes = runtimesOf(h);
    await runtimes.resolve("learner-1");
    await runtimes.resolve("learner-1");
    expect(h.lists.count).toBe(1);
    await h.vault.put("learner-1", {
      provider: "openai",
      apiKey: "sk-openai-0002",
      baseUrl: undefined,
    });
    runtimes.invalidate("learner-1");
    expect((await runtimes.resolve("learner-1"))?.keys).toEqual(["sk-openai-0002"]);
    expect(h.built).toHaveLength(2);
  });

  it("fails closed with an empty runtime when the vault cannot be read", async () => {
    const broken: CredentialVault = {
      ...memoryVault(),
      list: () => Promise.reject(new Error("vault down")),
    };
    const h = harness(broken);
    const errors: unknown[] = [];
    const logger: Logger = { ...silentLogger, error: (fields) => errors.push(fields) };
    const user = await runtimesOf(h, logger).resolve("learner-1");
    expect(user?.keys).toEqual([]);
    expect(h.built[0]?.catalog.models).toEqual([]);
    expect(errors).toEqual([{ err: "Error" }]);
  });
});

describe("createUserRuntimes flag", () => {
  it("records the status on the connection and rebuilds without it", async () => {
    const h = harness();
    await h.vault.put("learner-1", {
      provider: "openai",
      apiKey: "sk-openai-0001",
      baseUrl: undefined,
    });
    const runtimes = runtimesOf(h);
    await runtimes.resolve("learner-1");
    await runtimes.flag("learner-1", "openai", "auth_error");
    const [stored] = await h.vault.list("learner-1");
    expect(stored).toMatchObject({ status: "auth_error", validatedAt: h.clock.now() });
    const user = await runtimes.resolve("learner-1");
    expect(user?.keys).toEqual([]);
    expect(h.built.at(-1)?.catalog.models).toEqual([]);
  });
});
