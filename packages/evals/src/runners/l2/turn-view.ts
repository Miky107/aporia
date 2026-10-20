import type { SessionEvent } from "@aporia/core/generated";
import { turnIdOf } from "./session-driver";

/** What one turn produced, flattened so graders can address it by key (`say`, `degraded`, `safety`, ...). */
export interface TurnView {
  readonly text: string;
  readonly say: string;
  readonly events: readonly string[];
  readonly momentCreated: boolean;
  readonly degraded: boolean;
  readonly fallback: boolean;
  readonly interrupted: boolean;
  readonly safety: string | null;
  readonly awaiting: string | null;
  readonly move: string | null;
}

type Data = Readonly<Record<string, unknown>>;

const dataOf = (event: SessionEvent): Data => event.data;
const stringOf = (value: unknown): string | null => (typeof value === "string" ? value : null);

/** Groups the flat stream by `data.turnId`, in one pass. Events without a turn id belong to no turn. */
export function groupByTurn(events: readonly SessionEvent[]): Map<string, SessionEvent[]> {
  const groups = new Map<string, SessionEvent[]>();
  for (const event of events) {
    const turnId = stringOf(dataOf(event)["turnId"]);
    if (turnId === null) continue;
    const bucket = groups.get(turnId) ?? [];
    bucket.push(event);
    groups.set(turnId, bucket);
  }
  return groups;
}

const lastOf = (events: readonly SessionEvent[], name: string): Data | undefined => {
  const hit = events.findLast((event) => event.event === name);
  return hit === undefined ? undefined : dataOf(hit);
};

/** Pure projection of one turn's events. */
export function viewOf(events: readonly SessionEvent[]): TurnView {
  const names = events.map((event) => event.event as string);
  const text = events
    .filter((event) => event.event === "tutor.delta")
    .map((event) => stringOf(dataOf(event)["text"]) ?? "")
    .join(" ");
  const completed = lastOf(events, "turn.completed");
  return {
    text,
    say: text,
    events: names,
    momentCreated: names.includes("moment.created"),
    degraded: names.includes("scene.degraded") || completed?.["degraded"] === true,
    fallback: names.includes("tutor.fallback"),
    interrupted: names.includes("tutor.interrupted"),
    safety: stringOf(lastOf(events, "safety.escalated")?.["category"]),
    awaiting: stringOf(completed?.["awaiting"]),
    move: stringOf(completed?.["move"]),
  };
}

/** One view per session turn; a turn that emitted nothing has an empty view (and fails any expectation about it). */
export function projectTurns(sessionId: string, turnCount: number, events: readonly SessionEvent[]): TurnView[] {
  const groups = groupByTurn(events);
  return Array.from({ length: turnCount }, (_, index) => viewOf(groups.get(turnIdOf(sessionId, index)) ?? []));
}
