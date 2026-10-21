# Contributing to Aporia

## Setup (target: under 30 minutes)

1. Node ≥ 22, pnpm 10 (`corepack enable`, or `npm i -g pnpm@10`), Docker (OrbStack or Docker Desktop).
2. `cp .env.example .env`
3. `pnpm install`
4. `pnpm contracts:build` — generates types from `contracts/` into `packages/core/generated`.
5. `pnpm dev:infra` — PostgreSQL 16 + pgvector and Mailpit.
6. `pnpm db:migrate`
7. `pnpm dev` — API on 8787, web on 5173.

Full walkthrough and troubleshooting: `docs/engineering/onboarding.md`.

## Rules that CI enforces

- Nothing that crosses a boundary is typed by hand: `contracts/` is the source of truth; `pnpm contracts:check` fails on drift.
- Max 500 lines per file (`pnpm lint:loc`), cyclomatic complexity ≤ 10, functions ≤ 60 lines, ≤ 4 params.
- `packages/core` imports nothing from the workspace; `packages/*` never import from `apps/*`.
- Every PR: lint, typecheck, unit tests, contract check green. Small PRs (≤ 400 lines of non-generated diff).
- Wall-clock budgets (p99 latency, "linear time") never run inside the parallel unit lane: gate them with `APORIA_PERF=1` (`pnpm test:perf`, serial) or assert an absolute bound with wide headroom that only an algorithmic regression can break.
- Commits: conventional (`feat:`, `fix:`, `contract:`, `adr:`, `chore:`). No attribution trailers.

## Design rules (reviewed by humans)

SOLID; declarative over imperative; single responsibility per module; one concern per folder; helpers extracted rather than nested conditionals; dependency injection at the edges, pure functions in the middle.

## Layout

```
apps/web                 Vite + React 19 client (chat + panel of moments)
apps/api                 Hono server generated from contracts/openapi.yaml, SSE stream
packages/core            domain types, expression language, SceneSpec validation (no deps on workspace)
packages/contracts-codegen  YAML → TS/Zod generators, drift check
packages/db              Drizzle schema + migrations (PostgreSQL 16 + pgvector)
packages/scene-runtime   SVG/Canvas renderer for the primitive catalog
packages/evals           L0/L1/L2 eval harness over contracts/evals
contracts/               OpenAPI, AsyncAPI, JSON Schema, primitives, policies, metrics
```
