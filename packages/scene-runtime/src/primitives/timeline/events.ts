import { asPair, asString, isFiniteNumber, RenderError, type Props } from "../../props/read.js";
import { dataOrProp, recordsOf, stringsOf } from "../shared/records.js";
import type { RenderCtx } from "../types.js";

export const MAX_EVENTS = 60;
const DAY_MS = 86_400_000;

export interface TimelineEvent {
  readonly id: string;
  readonly label: string;
  /** Position on the axis: epoch milliseconds for ISO dates, the number itself otherwise. */
  readonly at: number;
}

export interface Scale {
  readonly lo: number;
  readonly hi: number;
  readonly isDate: boolean;
}

/** O(1) an ISO 8601 string or a finite number as an axis position. */
export function parseAt(value: unknown, what: string): number {
  if (isFiniteNumber(value)) return value;
  const parsed = typeof value === "string" ? Date.parse(value) : Number.NaN;
  if (!Number.isFinite(parsed)) throw new RenderError(`${what} must be an ISO date or a number`);
  return parsed;
}

const hasDate = (raw: readonly Props[]): boolean => raw.some((e) => typeof e["at"] === "string");

/** O(n) visible events (hidden ids dropped, at most 60) in props order; `events` may be `model.events`. */
export function eventsOf(props: Props, ctx: Pick<RenderCtx, "data">): { events: TimelineEvent[]; isDate: boolean } {
  const hidden = new Set(stringsOf(props["hidden"]));
  const raw = recordsOf(dataOrProp(props["events"], ctx.data, "events")).slice(0, MAX_EVENTS);
  const kept = raw.filter((e) => !hidden.has(asString(e["id"], "")));
  const events = kept.map((e) => {
    const id = asString(e["id"], "");
    return { id, label: asString(e["label"], id), at: parseAt(e["at"], `timeline event ${id}`) };
  });
  return { events, isDate: hasDate(kept) };
}

const rangeOfProps = (props: Props): { pair: readonly [number, number]; dated: boolean } | undefined => {
  const range = props["range"];
  if (!Array.isArray(range) || range.length !== 2) return undefined;
  const [a, b] = range as unknown[];
  const pair = asPair([parseAt(a, "range[0]"), parseAt(b, "range[1]")]);
  return pair ? { pair: [Math.min(...pair), Math.max(...pair)], dated: typeof a === "string" || typeof b === "string" } : undefined;
};

/** O(n) the zoom range, else the span of the events; a zero-width span is padded so positions stay finite. */
export function scaleOf(props: Props, events: readonly TimelineEvent[], isDate: boolean): Scale {
  const range = rangeOfProps(props);
  const ats = events.map((e) => e.at);
  const [lo, hi] = range?.pair ?? (ats.length > 0 ? [Math.min(...ats), Math.max(...ats)] : [0, 1]);
  const dated = isDate || (range?.dated ?? false);
  return hi > lo ? { lo, hi, isDate: dated } : { lo, hi: lo + (dated ? DAY_MS : 1), isDate: dated };
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** O(n log n) time to the previous event in time (0 for the first), in days for dates; aligned with `events`. */
export function gapsOf(events: readonly TimelineEvent[], isDate: boolean): number[] {
  const order = events.map((_, i) => i).sort((a, b) => (events[a]?.at ?? 0) - (events[b]?.at ?? 0) || a - b);
  const gaps = events.map(() => 0);
  order.forEach((index, rank) => {
    const previous = events[order[rank - 1] ?? index];
    const current = events[index];
    if (previous && current && rank > 0) gaps[index] = round2((current.at - previous.at) / (isDate ? DAY_MS : 1));
  });
  return gaps;
}

/** O(1) axis position formatted for text: ISO day for dates, locale-free number otherwise. */
export function formatAt(value: number, isDate: boolean): string {
  if (!isDate || Math.abs(value) > 8.64e15) return String(round2(value));
  return new Date(value).toISOString().slice(0, 10);
}
