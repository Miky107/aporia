/** Recursively sorts object keys so serialised output is deterministic. */
export function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, inner]) => [key, sortKeys(inner)]),
  );
}

/** Serialises a YAML-derived value as a TypeScript expression (JSON is a subset), keys sorted. */
export function tsLiteral(value: unknown): string {
  return JSON.stringify(sortKeys(value), null, 2);
}

/** `export const NAME: Type = <literal>;` */
export function exportConst(name: string, type: string, value: unknown): string {
  return `export const ${name}: ${type} = ${tsLiteral(value)};\n`;
}

/** `"a" | "b"` union type from a list of strings, sorted and de-duplicated. */
export function unionType(values: readonly string[]): string {
  const unique = [...new Set(values)].sort();
  return unique.length === 0 ? "never" : unique.map((v) => JSON.stringify(v)).join(" | ");
}

/** `tutor.delta` / `state-machine` / `riemann_area` -> `TutorDelta` / `StateMachine` / `RiemannArea`. */
export function pascal(text: string): string {
  return text
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

/** Copy of `record` without the listed keys. */
export function omitKeys(record: Readonly<Record<string, unknown>>, keys: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(Object.entries(record).filter(([key]) => !keys.includes(key)));
}
