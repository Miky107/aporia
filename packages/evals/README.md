# @aporia/evals

Eval harness for the tutor. Cases, suites and gates are contracts under `contracts/evals/`; this package runs them.

## Levels

| Level | What it checks                                                                                                                       | Needs a model |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------- |
| L0    | Contracts and cases are well formed (schemas, suites, guardrail lexicons).                                                           | no            |
| L1    | One task at a time: an executor produces the output of a case, graders compare it with the case expectations, gates read the report. | per executor  |
| L2    | Whole tutor sessions replayed through a session driver (`contracts/evals/sessions`).                                                 | per executor  |

## Executors (`--executor`)

- `fixture`: scripted, offline, deterministic. Default for CI and for `l1` / `l2` scripts.
- `replay`: replays recorded cassettes, offline.
- `runtime`: the real model runtime for the profile in `APORIA_PROFILE`. Calls models.

`APORIA_EVALS_RECORD=1` persists every outcome as a cassette so a runtime run can be replayed later.

Two decorators add run-time observations to the executor output without touching the task output:

- `withTurnEvents`: for cases that list `event-emitted` or `event-absent`, runs the real `createTutor` over memory ports and stores the emitted event names in `meta.events`. Fixture and replay use a scripted model runtime, runtime uses the real one. Events are recorded, never fabricated.
- `withJudge`: for cases that list `judge`, asks the rubric judge (`contracts/prompts/judge.rubric.yaml`) for a verdict and stores it in `meta.judge`. Only the runtime lane has a judge.

## Graders

Implemented: `schema`, `field-match`, `json-path-equals`, `range`, `contains`, `absent`, `expect`, the text graders (`leakage-lex`, `one-question`, `verdict-lexicon`, ...), the scene, probe and budget graders, and:

- `event-emitted` / `event-absent`: read `meta.events` (or `actual.events`). Without a stream they fail with "no event stream in actual/meta". Ownership of `expect` keys: `events.emitted` belongs to `event-emitted`; `events.absent` and `absent: [names]` belong to `event-absent`; `absent: { path: { absent: true } }` belongs to the `absent` grader.
- `policy`: checks the output against every `policy:<id>` tag of the case. Known ids map to a declarative check (`first_session`, `no_verdict_language`, `one_question_at_a_time`, `no_explain_before_attempt`); an unknown id fails.
- `judge`: reads the verdict in `meta.judge`. Offline sources with no verdict pass with a note ("judge: no verdict (offline)"); a runtime run with no verdict, or a failed judge call, fails.

Deferred (cases listing only deferred graders are skipped with a report note): `expr`, `leakage-sem`.

## Running

From the repo root (run `pnpm contracts:build` first when contracts changed):

```sh
# fixture lane: offline, no keys
pnpm --filter @aporia/evals l0
pnpm --filter @aporia/evals l1
pnpm --filter @aporia/evals l2

# runtime lane: real models
APORIA_PROFILE=<profile> pnpm --filter @aporia/evals eval --level l1 --executor runtime
```

Flags: `--level`, `--executor`, `--suite`, `--tags`, `--task`, `--session` (repeatable or comma-separated), `--threshold`, `--format`, `--contracts`, `--out`.

## Simulator

A learner simulator runs seeded personas (level, misconception, verbosity, language, hurry, mode) through multi-turn sessions against the real tutor engine, then grades every turn: one question where a move needs one, no verdict words, valid figure references, the tutor's language matching the learner's, at most `--turns` turns, and at most `TURN_LIMITS.maxModelCalls` model calls per turn.

```sh
pnpm --filter @aporia/evals simulate --personas 2 --turns 3
# optional: --seed S, --profile scripted|local, --goals file, --out dir
```

- `scripted` (default, CI): deterministic replies on a virtual clock; no network, no keys.
- `local`: the real models of the active profile. Requires `APORIA_PROFILE=local`.
- Goals come from `--goals <file>` or `contracts/evals/simulator/goals.yaml`, which is parametric and empty by default; with no goals each persona gets a placeholder goal.
- Output: `report.json`, `summary.md` and `results.jsonl` under `packages/evals/reports/simulate/<timestamp>/` unless `--out` is given. Exit 0 when every persona passes, 1 otherwise, 2 on usage or setup errors.

## Environment

- `APORIA_PROFILE`: model profile from the generated contracts (default `local`). Provider keys are read from the env names the profile references (`env:NAME`).
- `APORIA_EVALS_RECORD`: `1` records cassettes.

## Development

```sh
pnpm --filter @aporia/evals test
pnpm --filter @aporia/evals typecheck
pnpm --filter @aporia/evals lint
```
