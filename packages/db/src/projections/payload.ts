import type { EvidenceOutcome } from "./types";

type Payload = Readonly<Record<string, unknown>>;

export function readString(payload: Payload, key: string): string | null {
  const value = payload[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function readNumber(payload: Payload, key: string, fallback: number): number {
  const value = payload[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function readOptionalNumber(payload: Payload, key: string): number | null {
  const value = payload[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function readStrings(payload: Payload, key: string): string[] {
  const value = payload[key];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

const OUTCOMES: readonly EvidenceOutcome[] = ["consistent", "partial", "tension", "inconclusive"];

export function readOutcome(payload: Payload): EvidenceOutcome {
  const value = payload["outcome"];
  return OUTCOMES.find((outcome) => outcome === value) ?? "inconclusive";
}

export function readObject(payload: Payload, key: string): Record<string, unknown> {
  const value = payload[key];
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}
