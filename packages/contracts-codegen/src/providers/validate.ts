import { ContractError } from "../schema/types.js";
import {
  IMPLEMENTED_ADAPTERS,
  IMPLEMENTED_AUTH_METHODS,
  ProviderRegistrySchema,
  type ProviderEntry,
  type ProviderRegistry,
} from "./schema.js";

const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(["localhost", "127.0.0.1"]);

/** Values that appear more than once, each listed once. */
function duplicates<T>(values: readonly T[]): readonly T[] {
  return [...new Set(values.filter((value, index) => values.indexOf(value) !== index))];
}

/** A per-provider rule: a problem message, or undefined when the entry satisfies it. */
type EntryRule = (
  entry: ProviderEntry,
  catalogProviders: ReadonlySet<string>,
) => string | undefined;

function parseUrl(value: string): URL | undefined {
  try {
    return new URL(value);
  } catch {
    return undefined;
  }
}

/** https always; plain http only on loopback, and only for providers that run on the desktop (APORIA_DESKTOP). */
export const baseUrlProblem: EntryRule = (entry) => {
  const { mode, value } = entry.baseUrl;
  const needsValue = mode === "fixed" || mode === "preset-editable";
  if (needsValue !== (value !== undefined)) {
    return needsValue
      ? `baseUrl mode ${mode} needs a value`
      : `baseUrl mode ${mode} takes no value`;
  }
  if (value === undefined) return undefined;
  const url = parseUrl(value);
  if (url === undefined) return `baseUrl "${value}" is not a URL`;
  if (url.protocol === "https:") return undefined;
  if (url.protocol !== "http:" || !LOOPBACK_HOSTS.has(url.hostname)) {
    return `baseUrl "${value}" must be https (http is allowed only on localhost)`;
  }
  return entry.runtime.includes("desktop")
    ? undefined
    : `baseUrl "${value}" is http, but ${entry.id} does not run on desktop`;
};

/** Auth methods: unique, `none` alone, an OAuth block exactly for oauth_pkce, and only implemented methods and token kinds when enabled. */
export const authProblem: EntryRule = (entry) => {
  const methods = entry.auth.map((a) => a.method);
  if (new Set(methods).size !== methods.length) return `${entry.id} repeats an auth method`;
  if (methods.includes("none") && methods.length > 1)
    return `${entry.id}: none cannot be combined with other methods`;
  const missingOauth = entry.auth.find((a) => a.method === "oauth_pkce" && a.oauth === undefined);
  if (missingOauth !== undefined) return `${entry.id}: oauth_pkce needs an oauth block`;
  const strayOauth = entry.auth.find((a) => a.method !== "oauth_pkce" && a.oauth !== undefined);
  if (strayOauth !== undefined) return `${entry.id}: only oauth_pkce takes an oauth block`;
  const bearer = entry.auth.find((a) => a.oauth?.tokenKind === "bearer");
  if (entry.enabled && bearer !== undefined)
    return `${entry.id} is enabled but its token kind bearer is not implemented`;
  const unimplemented = methods.filter(
    (m) => !(IMPLEMENTED_AUTH_METHODS as readonly string[]).includes(m),
  );
  return entry.enabled && unimplemented.length > 0
    ? `${entry.id} is enabled but uses unimplemented auth ${unimplemented.join(", ")}`
    : undefined;
};

/** A provider whose adapter the runtime cannot run stays disabled. */
export const adapterProblem: EntryRule = (entry) => {
  if (entry.adapter === undefined) return undefined;
  return entry.enabled && !(IMPLEMENTED_ADAPTERS as readonly string[]).includes(entry.adapter)
    ? `${entry.id} is enabled but adapter ${entry.adapter} is not implemented`
    : undefined;
};

/** Text capability and an adapter go together; an openai-compatible endpoint always needs a base URL setting. */
export const textProblem: EntryRule = (entry) => {
  const text = entry.capabilities.includes("text");
  if (text !== (entry.adapter !== undefined)) {
    return text
      ? `${entry.id} has text capability but no adapter`
      : `${entry.id} has an adapter but no text capability`;
  }
  return entry.adapter === "openai-compatible" && entry.baseUrl.mode === "none"
    ? `${entry.id}: openai-compatible needs a baseUrl mode`
    : undefined;
};

/** Catalog discovery names a models.yaml provider; free text names none. */
export const discoveryProblem: EntryRule = (entry, catalogProviders) => {
  if (entry.discovery === "catalog") {
    if (entry.catalogProvider === undefined)
      return `${entry.id}: catalog discovery needs catalogProvider`;
    return catalogProviders.has(entry.catalogProvider)
      ? undefined
      : `${entry.id}: catalogProvider ${entry.catalogProvider} is not in models.yaml`;
  }
  return entry.catalogProvider === undefined
    ? undefined
    : `${entry.id}: ${entry.discovery} discovery takes no catalogProvider`;
};

/** Group rules: voice providers have no text adapter, subscriptions sign in, local providers run on the desktop only. */
export const groupProblem: EntryRule = (entry) => {
  if (entry.group === "voice" && entry.adapter !== undefined)
    return `${entry.id}: voice providers have no adapter`;
  if (entry.group === "subscription" && !entry.auth.some((a) => a.method === "oauth_pkce")) {
    return `${entry.id}: subscription providers sign in with oauth_pkce`;
  }
  if (entry.group === "local" && (entry.runtime.length !== 1 || entry.runtime[0] !== "desktop")) {
    return `${entry.id}: local providers run on desktop only`;
  }
  return entry.plan !== undefined && entry.group !== "subscription"
    ? `${entry.id}: plan is for subscription providers`
    : undefined;
};

const ENTRY_RULES: readonly EntryRule[] = [
  baseUrlProblem,
  authProblem,
  adapterProblem,
  textProblem,
  discoveryProblem,
  groupProblem,
];

/** Registry-wide rules: ids, aliases and routing orders are each unique, and an alias never shadows an id. */
function registryProblems(providers: readonly ProviderEntry[]): readonly string[] {
  const ids = providers.map((p) => p.id);
  const aliases = providers.flatMap((p) => p.aliases ?? []);
  const orders = providers.map((p) => p.order);
  const problems: string[] = [];
  const duplicated = duplicates(ids);
  if (duplicated.length > 0) problems.push(`duplicate ids: ${duplicated.join(", ")}`);
  if (duplicates(orders).length > 0) problems.push("order values must be unique");
  const collided = aliases.filter((alias) => ids.includes(alias));
  if (collided.length > 0) problems.push(`aliases collide with ids: ${collided.join(", ")}`);
  const repeated = duplicates(aliases);
  if (repeated.length > 0) problems.push(`aliases repeated: ${repeated.join(", ")}`);
  return problems;
}

function entryProblems(
  providers: readonly ProviderEntry[],
  catalogProviders: ReadonlySet<string>,
): readonly string[] {
  return providers.flatMap((entry) =>
    ENTRY_RULES.map((rule) => rule(entry, catalogProviders)).filter(
      (problem): problem is string => problem !== undefined,
    ),
  );
}

/** Validates providers.yaml. `catalogProviders` are the models.yaml provider keys that catalog entries may name. */
export function parseProviderRegistry(
  raw: unknown,
  catalogProviders: readonly string[],
): ProviderRegistry {
  const parsed = ProviderRegistrySchema.safeParse(raw);
  if (!parsed.success) {
    throw new ContractError(
      `providers.yaml: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
    );
  }
  const problems = [
    ...registryProblems(parsed.data.providers),
    ...entryProblems(parsed.data.providers, new Set(catalogProviders)),
  ];
  if (problems.length > 0)
    throw new ContractError(`providers.yaml invalid:\n- ${problems.join("\n- ")}`);
  return parsed.data;
}
