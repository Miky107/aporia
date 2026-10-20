import type { InteractionSpec, SpecExtensions } from "../spec-extensions.js";

/** The legacy v1 `control` of a SceneSpec. */
export interface LegacyControl {
  readonly kind?: string;
  readonly param: string;
  readonly range?: readonly number[] | undefined;
  readonly step?: number | undefined;
  readonly label?: string | undefined;
}

/** O(1) v2 interactions: declared ones win; else the v1 control becomes one slider `control` that sets its param. */
export function interactionsFromSpec(ext: SpecExtensions, control?: LegacyControl): InteractionSpec[] {
  if (ext.interaction.length > 0) return ext.interaction;
  if (!control) return [];
  return [
    {
      id: "control",
      kind: "slider",
      sets: control.param,
      label: control.label ?? control.param,
      ...(control.range?.length === 2 ? { range: [control.range[0] ?? 0, control.range[1] ?? 0] as [number, number] } : {}),
      ...(control.step === undefined ? {} : { step: control.step }),
    },
  ];
}
