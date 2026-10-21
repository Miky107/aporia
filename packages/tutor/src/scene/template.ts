import { expandTemplate } from "@aporia/core";
import { SCENE_POLICY, type SceneRequest, type SceneSpec } from "@aporia/core/generated";
import { verifyScene, type VerifyOptions } from "./verify.js";

/** The fast-path policy from `contracts/policies.yaml` (`scene.fastPath`). */
export type FastPathPolicy = typeof SCENE_POLICY.fastPath;

export type FastPathResult =
  | { readonly kind: "none" }
  | {
      readonly kind: "expanded";
      readonly spec: SceneSpec;
      readonly title: string;
      readonly elapsedMs: number;
    }
  | { readonly kind: "rejected"; readonly errors: readonly string[] };

/**
 * Expands the template a plan names into a figure without a model call (R-05 section 5). A request without a template,
 * or a policy that is off, yields `none` and the compose path runs. A template that fails expansion or verification
 * yields `rejected`, and the compose path runs as the fallback. The expansion and the verification use the same gate
 * as a composed draft.
 */
export function fastPathFor(
  request: SceneRequest,
  verify: VerifyOptions,
  now: () => number,
  policy: FastPathPolicy = SCENE_POLICY.fastPath,
): FastPathResult {
  if (!policy.enabled || request.template === undefined) return { kind: "none" };
  const started = now();
  const expanded = expandTemplate(request.template);
  if (!expanded.ok) return { kind: "rejected", errors: expanded.errors };
  const checked = verifyScene(expanded.spec, verify);
  if (!checked.ok) return { kind: "rejected", errors: checked.errors };
  return {
    kind: "expanded",
    spec: expanded.spec,
    title: expanded.title,
    elapsedMs: now() - started,
  };
}
