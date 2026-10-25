import { normalizeQuaternion } from "@aporia/core/quaternion";
import { z } from "zod";
import { targetExists } from "@aporia/scene-runtime";
import type { FigureViewState } from "../shared/types.js";
import { compatibleParam, readerOwned } from "../shared/scene-continuity.js";
const vector = z.tuple([z.number(), z.number(), z.number()]);
const camera = z
  .object({
    position: vector,
    target: vector,
    quaternion: z
      .tuple([z.number(), z.number(), z.number(), z.number()])
      .refine((q) => q.some((v) => v !== 0), "zero quaternion")
      .transform(normalizeQuaternion)
      .optional(),
    distance: z.number().positive().optional(),
  })
  .refine(
    (p) => Math.hypot(...p.position.map((v, i) => v - (p.target[i] ?? 0))) >= 1e-9,
    "camera position must differ from target",
  );
export const ViewStateSchema = z.object({
  parameters: z
    .array(
      z
        .string()
        .regex(/^[A-Za-z_]\w*$/)
        .max(100),
    )
    .max(100)
    .optional(),
  selection: z.array(z.string().min(1).max(200)).max(20).optional(),
  cameras: z
    .record(z.string().min(1).max(200), camera)
    .refine((v) => Object.keys(v).length <= 12)
    .optional(),
});
export function cleanView(view: FigureViewState, spec: unknown): FigureViewState {
  return {
    ...(view.parameters === undefined
      ? {}
      : {
          parameters: [...new Set(view.parameters)].filter(
            (name) => compatibleParam(spec, spec, name) && readerOwned(spec, name),
          ),
        }),
    ...(view.selection === undefined
      ? {}
      : { selection: view.selection.filter((ref) => targetExists(spec, ref)) }),
    ...(view.cameras === undefined
      ? {}
      : {
          cameras: Object.fromEntries(
            Object.entries(view.cameras).filter(([id]) => targetExists(spec, id)),
          ),
        }),
  };
}
