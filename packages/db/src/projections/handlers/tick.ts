import { recomputeFrontier } from "../frontier";
import type { Delta, EventHandler, KnId, MasteryRow, ProjectionContext } from "../types";

// system.tick flags concepts whose review is due. The loader supplies the due concepts (bounded, index-driven),
// so the clock is the event's own timestamp and replays stay deterministic.
function apply(context: ProjectionContext): readonly Delta[] {
  const { event } = context;
  const updated = new Map<KnId, MasteryRow>(context.mastery);
  const flagged = context.due
    .map((knId) => context.mastery.get(knId))
    .filter((row): row is MasteryRow => row !== undefined && row.state !== "needs_review");
  const upserts: Delta[] = flagged.map((row) => {
    const next: MasteryRow = { ...row, state: "needs_review" };
    updated.set(row.knId, next);
    return { op: "UpsertMastery", learnerId: event.learnerId, eventId: event.id, at: event.ts, row: next };
  });
  return [...upserts, ...recomputeFrontier(context, updated, flagged.map((row) => row.knId))];
}

export const tickHandler: EventHandler = {
  type: "system.tick",
  plan: () => ({ knIds: [], withDependents: false, due: true }),
  apply,
};
