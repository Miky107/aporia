import type { JsonValue } from "../json.js";

export const FOLLOW_UP_QUESTION = "¿Qué pasa con f(x₀) cuando mueves x₀?";

export type JsonPatchOp =
  | { readonly op: "add" | "replace"; readonly path: string; readonly value: JsonValue }
  | { readonly op: "remove"; readonly path: string };

export type MomentPatch = {
  readonly momentId: string;
  readonly patchSeq: number;
  readonly ops: JsonPatchOp[];
  readonly final: boolean;
};

/** Single JSON-Patch op that attaches the follow-up question to the SceneSpec. */
export function buildQuestionPatch(momentId: string): MomentPatch {
  return {
    momentId,
    patchSeq: 0,
    ops: [
      {
        op: "add",
        path: "/question",
        value: { text: FOLLOW_UP_QUESTION, expects: { kind: "direction" } },
      },
    ],
    final: true,
  };
}
