// Scene-level guards over a structural view (OUT-03, OUT-08 refs, OUT-09 readouts + text, OUT-12 bounds).
// The scene type itself stays generic: the composition root supplies the adapter (core's validateScene, etc.).
import type { GuardrailsConfig } from "../config/schema.js";
import { defineGuard } from "../define.js";
import { block, pass } from "../results.js";
import { sample } from "../metrics.js";
import type { Guard } from "../types.js";
import { findLeak } from "./leak/detector.js";

export type SceneTextKind = "question" | "say" | "label" | "annotation";

export interface SceneView {
  readonly texts: readonly { readonly kind: SceneTextKind; readonly text: string }[];
  /** Readouts bound to the quantity the student must predict. */
  readonly readouts: readonly { readonly onTarget: boolean; readonly revealAfter?: string }[];
  /** Ids referenced by the scene (momentRef, tourFocus, patch targets). */
  readonly refs: readonly string[];
}

export interface SceneValidation {
  readonly ok: boolean;
  readonly violations: readonly { readonly rule: string }[];
}

export interface SceneAdapter<S> {
  view(scene: S): SceneView;
  /** e.g. `(s) => validateScene(s, catalog)` from @aporia/core. */
  validate?(scene: S): SceneValidation;
}

export const sceneValidityGuard = <S>(adapter: SceneAdapter<S>): Guard<S> =>
  defineGuard("OUT-03", (scene) => {
    const v = adapter.validate?.(scene);
    if (v === undefined || v.ok) return pass(scene);
    return block(scene, { reasons: v.violations.map((x) => `scene.invalid:${x.rule}`), fallback: "degrade_scene" });
  });

export const sceneTextBoundsGuard = <S>(cfg: GuardrailsConfig, adapter: SceneAdapter<S>): Guard<S> =>
  defineGuard("OUT-12", (scene) => {
    const reasons = adapter
      .view(scene)
      .texts.filter((t) => t.text.length > cfg.sceneText[t.kind])
      .map((t) => `text_too_long:${t.kind}`);
    return reasons.length === 0 ? pass(scene) : block(scene, { reasons, fallback: "degrade_scene" });
  });

/** OUT-09 on a scene: visible texts must not leak, and target readouts must wait for the prediction. */
export const sceneLeakGuard = <S>(cfg: GuardrailsConfig, adapter: SceneAdapter<S>): Guard<S> =>
  defineGuard("OUT-09.scene", (scene, ctx) => {
    const expected = ctx.moment?.expected;
    if (ctx.moment?.state !== "awaiting_prediction" || expected === undefined) return pass(scene);
    const view = adapter.view(scene);
    const reasons: string[] = [];
    for (const t of view.texts) {
      const code = findLeak(t.text, expected, cfg);
      if (code !== undefined) reasons.push(`leak.${code}:${t.kind}`);
    }
    if (cfg.answerLeak.requireRevealAfterForTargetReadouts && view.readouts.some((r) => r.onTarget && r.revealAfter !== "prediction")) {
      reasons.push("leak.readout");
    }
    return reasons.length === 0 ? pass(scene) : block(scene, { reasons, fallback: "degrade_scene", metrics: [sample("answer_leak_rate")] });
  });

/** OUT-08 on a scene: every referenced id must be a moment of the session. */
export const sceneRefsGuard = <S>(adapter: SceneAdapter<S>): Guard<S> =>
  defineGuard("OUT-08.scene", (scene, ctx) => {
    const known = ctx.moment?.momentIds;
    if (known === undefined) return pass(scene);
    const dangling = adapter.view(scene).refs.filter((id) => !known.has(id));
    if (dangling.length === 0) return pass(scene);
    return block(scene, { reasons: ["dangling_ref"], fallback: "degrade_scene", metrics: [sample("dangling_ref_count", dangling.length)] });
  });
