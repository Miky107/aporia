/** Tolerant readers over case data: eval case inputs are partial, so every read has a default. */
export type Rec = Readonly<Record<string, unknown>>;

export function rec(value: unknown): Rec {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Rec) : {};
}

/** Reads a nested value by key path; undefined as soon as a step is not an object. */
export function at(value: unknown, ...path: readonly string[]): unknown {
  return path.reduce<unknown>((current, key) => rec(current)[key], value);
}

export function str(value: unknown, fallback = ""): string {
  if (value === undefined || value === null) {
    return fallback;
  }
  return typeof value === "string" ? value : JSON.stringify(value);
}

export function dump(value: unknown): string {
  return value === undefined ? "" : JSON.stringify(value);
}

export function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? (value as readonly unknown[]) : [];
}
