# @aporia/tutor

The tutor turn loop (R-07): interpret, decide (pure code), then clarify, explain or plan with `compose.scene` running beside the reply, and a single settle step that closes the turn.

- `say` streams: each sentence of the reply goes through a sentence gate (a guardrails `StreamGuard`: verdict lexicon, cut after the first question, words-per-sentence cap), `[[fig]]` resolution and the answer-leak guard, then becomes a `tutor.delta`. Nothing waits for the whole reply.
- No templates: the model composes from the catalog, the engines and the grounding. When a turn is cut the ladder is: repair, degrade the scene, keep the previous moment, Socratic text turn. If speech had started, the sentence in flight is finished and a model-written transition follows when budget allows.
- Context blocks are data (`contracts/prompts/blocks.yaml`); `domains/{{...}}` includes resolve per thread, with `_default` as fallback.

## Evals

`@aporia/evals` adapts the tutor, not the other way round: the tutor has no dependency on evals. `createSessionDriver` returns a structural twin of the evals `SessionDriver` port (checked by `src/__tests__/evals-compat.test.ts` against a copy of the interface), and the `TaskExecutor` for L1 is written inside evals on top of the tutor's task definitions and `ModelRuntime`.
