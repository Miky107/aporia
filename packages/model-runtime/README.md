# @aporia/model-runtime

Provider-agnostic model runtime (ADR-034, R-06 D1-D12). Our own `ModelProvider` port; the AI SDK is an adapter detail.

Entry points: `.` (engine, registry, output, budget, cache, cost, trace, record), `./aisdk` (adapters), `./testing`
(scripted provider, virtual clock, snapshots, cassette fetch, evals executor, Ollama profile).

Layout: `domain ports registry routing engine output budget cache cost trace record template adapters/aisdk testing`.

## Boundaries (enforced by eslint)

- `@ai-sdk/*` and `ai` imports are allowed only in `src/adapters/aisdk/**`; the `ai` helpers are forbidden everywhere.
- The package imports no other workspace package.
- Adapters call only `LanguageModelV4.doStream`.

## Verified AI SDK facts (from published types, `@ai-sdk/provider` 4.0.30)

1. `LanguageModelV4.doStream(options)` resolves `{ stream: ReadableStream<LanguageModelV4StreamPart> }`; parts are
   `text-delta{delta}`, `reasoning-delta{delta}`, `tool-input-delta{id,delta}`, `tool-call{input: string}`,
   `response-metadata`, `finish{usage, finishReason.unified}` and `error{error}`. Call options carry a top-level
   `reasoning: 'none'|'low'|'provider-default'|...`, `responseFormat`, `tools`, `toolChoice` and `providerOptions`.
   `@ai-sdk/openai-compatible` 3.0.73 is V4 (provider 4.0.30), so no version pinning is needed.
2. `openai-compatible` 3.0.73 sends the unified `reasoning` level verbatim as `reasoning_effort` (anything but
   `provider-default`), and maps both `delta.reasoning_content` and `delta.reasoning` to `reasoning-delta`. Verified
   against Ollama `/v1`: `reasoning_effort:"none"` disables thinking, `think:false` does not, and reasoning arrives as a
   separate channel (never inline `<think>` tags). `providerOptions[<provider name>]` is still spread into the body for
   families that need a vendor flag.
3. Forced-tool structured output is transported as `tools:[{type:'function', name, inputSchema, strict}]` plus
   `toolChoice:{type:'tool', toolName}`; the JSON arrives as `tool-input-delta` (or one `tool-call` when not streamed).

## Pending live run

`src/live/*.live.test.ts` (gated by `APORIA_LIVE=1`, names suffixed "pending live run") cover the two Ollama facts that
cannot be proven offline: `reasoning_effort:"none"` is honored by the `:cloud` model, and a forced tool call works while thinking
is on. Cassettes (`CASSETTE_MODE=record|replay`, secrets redacted) make them replayable once recorded.

## Deviations from ADR-034

- No `@aporia/core` dependency: `PromptContract` is a local structural type.
- `template/` is its own folder, `structured/` is named `output/`, `telemetry/` is named `trace/`, `run.ts` is `runtime.ts`.
- `TaskOutput` gains `streamSchemas`; the catalog gains `reasoningAllowance`; usage events may carry `reportedCostMicroUsd`.
- Invalid input or template failure yields `no_route` with an `invalid_request` cause.
- One top-level catch guarantees a single final `done` even when a bug throws.
- A `usage` event replaces (does not sum) and must precede `finish`.
- Reasoning content is dropped; only its length is counted.

## Contract alignment (models.yaml v2, RUNTIME_POLICY)

The catalog and policy come from `@aporia/core/generated` through pure mappers: `registry/from-generated.ts`
(`catalogFromGenerated`) and `engine/from-policy.ts` (`policyFromGenerated`). `registry/catalog-schema.ts` remains only as
the normalized runtime view the mapper targets (not a parallel source of truth). Pricing is integer micro-USD per 1M tokens;
cost is `round(sum(tokens x price) / 1e6)`. Give-up ladder reason is `socratic_text`.

Every ADR-034 §4 fact comes from models.yaml v2 (cache write price, `promptCache.{kind,maxMarkers,minPrefixTokens}`,
`latency.p50FirstTokenMs`, `reasoning.{control,allowance,outputFormat}`, `streaming.{supported,usageInStream}`). Notes:
- `long_context` capability is not a runtime routing capability and is dropped
- per-profile `providers` overrides (baseUrl, apiKeyEnv): pass `catalogFromGenerated(src, { profile })` to select a
  profile; without it the first profile that sets an override wins, in profile order
