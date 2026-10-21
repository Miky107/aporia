import { omitKeys, pascal } from "../emit/literal.js";
import type { DomainSchema } from "./domain.js";
import { ContractError, asRecord } from "./types.js";

type Json = Readonly<Record<string, unknown>>;

const DEF_PREFIX = "#/$defs/";

function rewriteRef(
  ref: string,
  owner: string | undefined,
  domain: readonly DomainSchema[],
): string {
  if (ref.startsWith(DEF_PREFIX) && owner !== undefined) {
    return `#/components/schemas/${owner}${pascal(ref.slice(DEF_PREFIX.length))}`;
  }
  const file = ref.split("/").pop() ?? ref;
  const target = domain.find((entry) => entry.file === file);
  if (target === undefined) return ref;
  return `#/components/schemas/${target.title}`;
}

/** Rewrites `$ref`s (file refs -> components, local `$defs` -> prefixed components) throughout a value. */
function rewrite(
  value: unknown,
  owner: string | undefined,
  domain: readonly DomainSchema[],
): unknown {
  if (Array.isArray(value)) return value.map((item) => rewrite(item, owner, domain));
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value as Json).map(([key, inner]) => [
      key,
      key === "$ref" && typeof inner === "string"
        ? rewriteRef(inner, owner, domain)
        : rewrite(inner, owner, domain),
    ]),
  );
}

function componentsOf(
  entry: DomainSchema,
  domain: readonly DomainSchema[],
): readonly (readonly [string, unknown])[] {
  const full = entry.schema as Json;
  const $defs = full["$defs"];
  const main = omitKeys(full, ["$schema", "$id", "$defs", "examples"]);
  const defs = Object.entries(($defs ?? {}) as Json).map(
    ([name, def]) => [`${entry.title}${pascal(name)}`, rewrite(def, entry.title, domain)] as const,
  );
  return [[entry.title, rewrite(main, entry.title, domain)], ...defs];
}

/**
 * Makes an OpenAPI document self-contained: external schema file refs become `components.schemas.<Title>`,
 * so tools that cannot resolve relative files (openapi-typescript) get a single document.
 */
export function bundleOpenApi(doc: unknown, domain: readonly DomainSchema[]): unknown {
  const root = asRecord(doc, "openapi");
  const components = asRecord(root["components"] ?? {}, "components");
  if ("schemas" in components)
    throw new ContractError("openapi components.schemas already defined; bundling would clash");
  const schemas = Object.fromEntries(domain.flatMap((entry) => componentsOf(entry, domain)));
  const rewritten = rewrite(root, undefined, domain) as Json;
  // Use the rewritten components too: file refs inside components.responses/parameters must become component refs.
  return {
    ...rewritten,
    components: { ...(rewritten["components"] as Json), schemas },
  };
}
