// The providers the Models section offers, read from the generated registry (contracts/providers.yaml). Nothing here
// lists providers by hand: labels, endpoints, sign-in methods and terms notes all come from the registry entries.
import { PROVIDER_REGISTRY } from "@aporia/core/generated";
import type {
  ProviderAuthMethod,
  ProviderGroup,
  ProviderRuntime,
  ProviderSpec,
} from "@aporia/core/generated";

import { en } from "../../i18n/en";
import type { MessageKey } from "../../i18n/en";
import { UI_LOCALE } from "../../i18n/t";
import { isDesktopRuntime } from "../session/api/apiRuntime";
import type { ModelTier, ProviderId, TierChoice } from "./api";

/**
 * Where a hosted web build runs. The browser talks to the server runtime; providers that run on the desktop only
 * (local runtimes on loopback) wait for the desktop shell, so the hosted form does not offer them.
 */
export const WEB_RUNTIME: ProviderRuntime = "server";

/** The registry runtime of this window: desktop inside the Tauri shell, server otherwise. */
export function currentRuntime(): ProviderRuntime {
  return isDesktopRuntime() ? "desktop" : WEB_RUNTIME;
}

const speaks = (spec: ProviderSpec): boolean => spec.capabilities.includes("text");

/** The registry entries a runtime can connect: text providers in routing order, then voice providers. */
export function providersFor(runtime: ProviderRuntime): readonly ProviderSpec[] {
  const usable = PROVIDER_REGISTRY.filter((spec) => spec.runtime.includes(runtime)).sort(
    (a, b) => a.order - b.order,
  );
  return [...usable.filter(speaks), ...usable.filter((spec) => !speaks(spec))];
}

/** The providers a hosted learner can add, in the order the picker lists them. Voice providers come last. */
export const PROVIDERS: readonly ProviderId[] = providersFor(WEB_RUNTIME).map((spec) => spec.id);

/** The order the picker shows registry groups in. A group with no provider for the runtime is not shown. */
export const GROUP_ORDER: readonly ProviderGroup[] = [
  "api_key",
  "compatible",
  "subscription",
  "local",
  "agent",
  "voice",
];

export interface ProviderGroupList {
  readonly group: ProviderGroup;
  readonly providers: readonly ProviderSpec[];
}

const folded = (text: string): string =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();

/** Whether a registry entry matches a search: its id, aliases, or label in either language. */
export function matchesQuery(spec: ProviderSpec, query: string): boolean {
  const needle = folded(query.trim());
  if (needle === "") return true;
  const haystack = [spec.id, spec.label.en, spec.label.es, ...(spec.aliases ?? [])];
  return haystack.some((text) => folded(text).includes(needle));
}

/**
 * The runtime's providers that match the search, grouped by registry group, each group in registry order. Local
 * runtimes that take no credential (method none) only ever appear on the desktop.
 */
export function groupedProviders(runtime: ProviderRuntime, query = ""): ProviderGroupList[] {
  const matching = providersFor(runtime).filter(
    (spec) => matchesQuery(spec, query) && (runtime === "desktop" || !connectsWithoutKey(spec.id)),
  );
  return GROUP_ORDER.map((group) => ({
    group,
    providers: matching.filter((spec) => spec.group === group),
  })).filter((entry) => entry.providers.length > 0);
}

export const TIERS: readonly ModelTier[] = ["economy", "intermediate", "advanced"];

const BY_ID: ReadonlyMap<string, ProviderSpec> = new Map(
  PROVIDER_REGISTRY.map((spec) => [spec.id, spec]),
);

export function providerSpec(provider: ProviderId): ProviderSpec | undefined {
  return BY_ID.get(provider);
}

/** The registry label in the interface language; the id itself if the registry no longer has the provider. */
export function providerLabel(provider: ProviderId): string {
  return providerSpec(provider)?.label[UI_LOCALE] ?? provider;
}

const offers = (provider: ProviderId, method: ProviderAuthMethod): boolean =>
  providerSpec(provider)?.auth.some((auth) => auth.method === method) ?? false;

/** Whether the learner pastes a key for this provider. Providers whose only method is none take no key at all. */
export function acceptsKey(provider: ProviderId): boolean {
  return offers(provider, "api_key");
}

/** Whether this provider offers the generic OAuth PKCE sign-in (start and callback under /settings/providers). */
export function offersOAuth(provider: ProviderId): boolean {
  return offers(provider, "oauth_pkce");
}

/** The id of an offered provider with OAuth sign-in, or undefined for anything else (such as a tampered value). */
export function oauthProvider(value: string): ProviderId | undefined {
  const spec = BY_ID.get(value);
  return spec !== undefined && offersOAuth(spec.id) ? spec.id : undefined;
}

/** Whether the provider connects with no credential at all: a local runtime the learner points at. */
export function connectsWithoutKey(provider: ProviderId): boolean {
  const auth = providerSpec(provider)?.auth ?? [];
  return auth.length > 0 && auth.every((entry) => entry.method === "none");
}

/**
 * Whether the add form asks for an endpoint. none and fixed take none (the adapter default or the registry value is
 * always used); preset-editable is optional and falls back to the preset; required has no default. The server applies
 * the SSRF policy to whatever is sent.
 */
export function endpointField(provider: ProviderId): "required" | "optional" | "none" {
  const mode = providerSpec(provider)?.baseUrl.mode;
  if (mode === "required") return "required";
  return mode === "preset-editable" ? "optional" : "none";
}

/** The registry's endpoint when it is fixed: shown read-only, never sent. */
export function fixedEndpoint(provider: ProviderId): string | undefined {
  const baseUrl = providerSpec(provider)?.baseUrl;
  return baseUrl?.mode === "fixed" ? baseUrl.value : undefined;
}

/** The endpoint used when the learner leaves an optional one empty. */
export function endpointPreset(provider: ProviderId): string | undefined {
  const baseUrl = providerSpec(provider)?.baseUrl;
  return baseUrl?.mode === "preset-editable" ? baseUrl.value : undefined;
}

const isMessageKey = (key: string): key is MessageKey => Object.hasOwn(en, key);

/** The catalog key of the provider's terms note (registry tosNote), when it has one the catalog knows. */
export function tosNoteKey(provider: ProviderId): MessageKey | undefined {
  const note = providerSpec(provider)?.tosNote;
  if (note === undefined) return undefined;
  const key = `models.tos.${note}`;
  return isMessageKey(key) ? key : undefined;
}

/** A model id to show as an example in a free-text tier: the tier default when there is one. */
export function exampleModel(choice: TierChoice): string {
  return choice.default ?? "model-id";
}
