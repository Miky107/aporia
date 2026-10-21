import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createContext } from "../generators/types.js";
import { parseModels } from "../models/validate.js";
import { asRecord } from "../schema/types.js";
import { IMPLEMENTED_AUTH_METHODS } from "./schema.js";
import { parseProviderRegistry } from "./validate.js";

const CONTRACTS = join(import.meta.dirname, "..", "..", "..", "..", "contracts");
const ctx = createContext(CONTRACTS);
const models = parseModels(ctx.load("models.yaml"));
const registry = parseProviderRegistry(ctx.load("providers.yaml"), Object.keys(models.providers));
const enabled = registry.providers.filter((p) => p.enabled);
const registeredIds = enabled.map((p) => p.id).sort();
const legacyAliases = enabled.flatMap((p) => p.aliases ?? []).sort();
const openapi = ctx.load("openapi.yaml");
const connection = ctx.load("schemas/provider-connection.schema.yaml");

/** Walks object keys; each step must be an object. */
function at(value: unknown, ...keys: string[]): unknown {
  return keys.reduce<unknown>((node, key) => asRecord(node, key)[key], value);
}

const sortedEnum = (schema: unknown): string[] =>
  [...(asRecord(schema, "enum holder")["enum"] as string[])].sort();

const providerParam = (): unknown => at(openapi, "components", "parameters", "provider", "schema");
const putProvider = (): unknown =>
  at(
    openapi,
    "paths",
    "/settings/providers",
    "put",
    "requestBody",
    "content",
    "application/json",
    "schema",
    "properties",
    "provider",
  );

describe("registry and OpenAPI parity", () => {
  it("the provider path parameter lists exactly the enabled registry ids", () => {
    expect(sortedEnum(providerParam())).toEqual(registeredIds);
  });

  it("PUT /settings/providers accepts the registered ids plus the legacy aliases, and nothing else", () => {
    expect(sortedEnum(putProvider())).toEqual([...registeredIds, ...legacyAliases].sort());
  });

  it("PUT /settings/providers takes an https or loopback-http baseUrl; the registry decides the rest", () => {
    expect(
      at(
        openapi,
        "paths",
        "/settings/providers",
        "put",
        "requestBody",
        "content",
        "application/json",
        "schema",
        "properties",
        "baseUrl",
        "pattern",
      ),
    ).toBe("^https?://");
  });

  it("the OpenRouter OAuth paths are deprecated aliases of the generic provider routes", () => {
    for (const step of ["start", "callback"]) {
      expect(
        at(openapi, "paths", `/settings/providers/openrouter/oauth/${step}`, "post", "deprecated"),
      ).toBe(true);
      expect(
        at(openapi, "paths", `/settings/providers/{provider}/oauth/${step}`, "post", "deprecated"),
      ).toBeUndefined();
    }
  });

  it("the connection schema names the enabled providers and the implemented auth methods", () => {
    expect(sortedEnum(at(connection, "properties", "provider"))).toEqual(registeredIds);
    expect(sortedEnum(at(connection, "properties", "auth", "properties", "method"))).toEqual(
      [...IMPLEMENTED_AUTH_METHODS].sort(),
    );
  });
});
