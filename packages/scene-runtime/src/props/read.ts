export type Props = Readonly<Record<string, unknown>>;
export type Pair = readonly [number, number];

/** A primitive could not be drawn; the degradation ladder (ADR-028) catches it. */
export class RenderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RenderError";
  }
}

export const isRecord = (value: unknown): value is Props =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

export const asString = (value: unknown, fallback: string): string => (typeof value === "string" ? value : fallback);

export const asBoolean = (value: unknown, fallback: boolean): boolean =>
  typeof value === "boolean" ? value : fallback;

export const asNumber = (value: unknown, fallback: number): number => (isFiniteNumber(value) ? value : fallback);

export function asPair(value: unknown): Pair | undefined {
  if (!Array.isArray(value) || value.length !== 2) return undefined;
  const [a, b] = value as unknown[];
  return isFiniteNumber(a) && isFiniteNumber(b) ? [a, b] : undefined;
}

export function requirePair(value: unknown, what: string): Pair {
  const pair = asPair(value);
  if (!pair) throw new RenderError(`${what} must be [number, number]`);
  return pair;
}

export function requireNumber(value: unknown, what: string): number {
  if (!isFiniteNumber(value)) throw new RenderError(`${what} must be a finite number`);
  return value;
}

export function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.find((candidate) => candidate === value) ?? fallback;
}
