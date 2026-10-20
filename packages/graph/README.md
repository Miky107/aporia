# @aporia/graph

Pure domain of R-10 (history as a graph, progressions). Depends only on `@aporia/core`; `@aporia/db`
depends on this package and supplies the Postgres adapters (`packages/db/src/graph/`). No IO, no clock,
no randomness: every function takes `now` and ids are `uuidv5(eventId:ordinal)`, so replays are idempotent.

## Ports (`src/ports`)

- `GraphReader`: `frontier(l,c,k)`, `due(l,now,k)`, `openMisconceptions(l,k)`, `recentEvidence(l,thread,k)`,
  `prereqChain(l,kn,maxDepth,k)`, `recentMoments(thread,k)`, `mastery(l,knIds)` (max 100 ids).
- `GraphWriter`: `apply(learnerId, deltas)`; AddNode/AddEdge/AddEvidence are insert-if-absent.
- `ProjectionStore` + `createProjectionRunner({store, writer}).project(event)`: the event hook.
- `ProgressionQuery` (`createProgressionQuery(reader)`): `excerpt`, `progressions`, `rankedFrontier`.
- In-memory adapters: `@aporia/graph/memory` (`createMemoryGraph`), the reference the db adapter must match.

## What the tutor must call

1. Per turn: `createProgressionQuery(reader).excerpt({learnerId, threadId, contractId, now, stuckOn?})`.
   Returns a `PlannerExcerpt` validated against the generated schema (at most 29 rows).
2. After each event is appended (same transaction): `runner.project(event)`. Handled types:
   `evidence.recorded`, `misconception.detected`; others only advance the cursor.
3. For a progression view: `query.progressions(learnerId, knIds)`; for ranked candidates:
   `query.rankedFrontier(learnerId, contractId, now, k)`.

## Complexity guarantees

- Excerpt: 6 indexed, limit-bounded queries (5 in parallel, then the prerequisite chain). Closure read is depth <= 3.
- Projection: loads only the touched concepts and their direct dependents; frontier is recomputed for those
  only. O(touched + dependents) per event, no quadratic loops anywhere.
- Ranking: O(w log w) over a window of 20 rows, total order (rank desc, knId asc).
- Mastery decay is read-side only; stored rows are never rewritten by time passing.

## Deviations from R-10

- Excerpt frontier keeps index (score) order; the readiness/novelty/spacing ranking is `rankedFrontier`.
- `misconception.detected` also writes a prediction node and an `about` edge, because `holds` must start at a
  prediction or episode.
- `lastReviewAt` is set only for evidence of kind `review` (packages/db projections call this same function; there is no second copy).
