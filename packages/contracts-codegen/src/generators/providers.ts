import { exportConst, omitKeys, unionType } from "../emit/literal.js";
import { parseModels } from "../models/validate.js";
import {
  BASE_URL_MODES,
  CAPABILITIES,
  DISCOVERY_KINDS,
  IMPLEMENTED_ADAPTERS,
  IMPLEMENTED_AUTH_METHODS,
  PROVIDER_GROUPS,
  RUNTIMES,
  TOKEN_KINDS,
  type ProviderEntry,
} from "../providers/schema.js";
import { parseProviderRegistry } from "../providers/validate.js";
import type { Generator } from "./types.js";

const TYPES = `export interface ProviderOAuth {
  readonly authorizeUrl: string;
  /** The exchange endpoint: the code and PKCE verifier go here for the key or token. */
  readonly tokenUrl: string;
  readonly scopes: readonly string[];
  readonly tokenKind: ProviderTokenKind;
  readonly refresh: boolean;
  readonly clientIdEnv?: string;
}

export interface ProviderAuth {
  readonly method: ProviderAuthMethod;
  readonly oauth?: ProviderOAuth;
}

export interface ProviderSpec {
  readonly id: RegisteredProviderId;
  readonly label: { readonly en: string; readonly es: string };
  readonly group: ProviderGroup;
  readonly adapter?: ProviderAdapter;
  readonly catalogProvider?: string;
  /** none: the adapter default; fixed: always used; preset-editable: used unless the learner gives one; required: the learner gives one. */
  readonly baseUrl: { readonly mode: ProviderBaseUrlMode; readonly value?: string };
  readonly auth: readonly ProviderAuth[];
  readonly keyFormat?: string;
  readonly docsUrl?: string;
  readonly capabilities: readonly ProviderCapability[];
  readonly discovery: ProviderDiscovery;
  readonly plan?: string;
  readonly runtime: readonly ProviderRuntime[];
  readonly tosNote?: string;
  readonly experimental: boolean;
  readonly order: number;
  readonly aliases?: readonly string[];
}
`;

/** Only enabled providers reach the generated output; a disabled one stays out of the API and the web. */
function enabledInOrder(providers: readonly ProviderEntry[]): readonly ProviderEntry[] {
  return providers.filter((p) => p.enabled).sort((a, b) => a.order - b.order);
}

export const providersGenerator: Generator = {
  file: "providers.ts",
  generate: (ctx) => {
    const models = parseModels(ctx.load("models.yaml"));
    const registry = parseProviderRegistry(
      ctx.load("providers.yaml"),
      Object.keys(models.providers),
    );
    const enabled = enabledInOrder(registry.providers);
    const specs = enabled.map((p) => omitKeys(p, ["enabled"]));
    const aliases = Object.fromEntries(
      enabled.flatMap((p) => (p.aliases ?? []).map((alias) => [alias, p.id])),
    );
    return [
      `export type RegisteredProviderId = ${unionType(enabled.map((p) => p.id))};`,
      `export type ProviderGroup = ${unionType(PROVIDER_GROUPS)};`,
      `export type ProviderAdapter = ${unionType(IMPLEMENTED_ADAPTERS)};`,
      `export type ProviderAuthMethod = ${unionType(IMPLEMENTED_AUTH_METHODS)};`,
      `export type ProviderTokenKind = ${unionType(TOKEN_KINDS)};`,
      `export type ProviderBaseUrlMode = ${unionType(BASE_URL_MODES)};`,
      `export type ProviderCapability = ${unionType(CAPABILITIES)};`,
      `export type ProviderDiscovery = ${unionType(DISCOVERY_KINDS)};`,
      `export type ProviderRuntime = ${unionType(RUNTIMES)};\n`,
      TYPES,
      "/** Auth methods the runtime can run. Every enabled provider uses only these. */",
      exportConst("AUTH_METHODS", "readonly ProviderAuthMethod[]", IMPLEMENTED_AUTH_METHODS),
      "/** Enabled providers in routing order (lower order is tried first). Generated from contracts/providers.yaml. */",
      exportConst("PROVIDER_REGISTRY", "readonly ProviderSpec[]", specs),
      exportConst(
        "PROVIDER_IDS",
        "readonly RegisteredProviderId[]",
        enabled.map((p) => p.id),
      ),
      "/** Legacy ids accepted on write and mapped to a registered provider; never returned. */",
      exportConst("PROVIDER_ALIASES", "Readonly<Record<string, RegisteredProviderId>>", aliases),
    ].join("\n");
  },
};
