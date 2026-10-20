import type { Moment } from "@aporia/core/generated";
import type { SessionEventDraft } from "../domain/types.js";

/**
 * What the scene branch settled on. `notes` (scene.invalid, scene.degraded, catalog.gap) are emitted by the turn's
 * finalize step, after the speech, so the stream order does not depend on which branch finished first.
 */
export type SceneOutcome =
  | { readonly kind: "new"; readonly moment: Moment; readonly degraded: boolean; readonly notes: readonly SessionEventDraft[] }
  | { readonly kind: "kept"; readonly notes: readonly SessionEventDraft[] }
  | { readonly kind: "none"; readonly notes: readonly SessionEventDraft[] };
