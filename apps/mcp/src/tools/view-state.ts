import { z } from "zod";
import { targetExists } from "@aporia/scene-runtime";
import type { FigureViewState } from "../shared/types.js";
const vector = z.tuple([z.number(), z.number(), z.number()]);
export const ViewStateSchema = z.object({
  selection: z.array(z.string().min(1).max(200)).max(20).optional(),
  cameras: z
    .record(z.string().min(1).max(200), z.object({ position: vector, target: vector }))
    .refine((v) => Object.keys(v).length <= 12)
    .optional(),
});
export function cleanView(view: FigureViewState, spec: unknown): FigureViewState {
  return {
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
