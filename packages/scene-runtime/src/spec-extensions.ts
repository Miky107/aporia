import type { Presentation } from "./presentation/index.js";
import {
  SceneSpecSchema,
  type Citation,
  type Claim,
  type Interaction,
  type Layout,
  type Simulation,
} from "@aporia/core/generated";
import { z } from "zod";
import { derivedChips, derivedSources, type DerivedChip } from "@aporia/core";

/**
 * SceneSpec v2 extension fields, read from `@aporia/core/generated` (ADR-019: contracts are the source of truth).
 * Nothing is defined locally: this module only re-exports the generated schemas and names the types the runtime uses.
 */
export {
  CitationSchema,
  ClaimSchema,
  InteractionSchema,
  LayoutSchema,
  SimulationSchema,
} from "@aporia/core/generated";

const MODEL = SceneSpecSchema.shape.model.shape;
const SPEC = SceneSpecSchema.shape;

/** Declared parameter objects (`model.params.<name>` with `init`), as the contract spells them. */
export const ParamDeclSchema = MODEL.params.unwrap().valueType.options[2];

/** The v2 fields of a spec, each parsed by its generated schema. Absent fields stay absent. */
export const ExtensionsSchema = z.object({
  params: z.record(z.string(), ParamDeclSchema).optional(),
  derived: MODEL.derived,
  simulation: MODEL.simulation,
  interaction: SPEC.interaction,
  layout: SPEC.layout,
  claims: SPEC.claims,
  citations: SPEC.citations,
  presentation: SPEC.presentation,
});

export type ParamDecl = z.infer<typeof ParamDeclSchema>;
export type ClaimSpec = Claim;
export type CitationSpec = Citation;
export type InteractionSpec = Interaction;
export type InteractionKind = Interaction["kind"];
export type LayoutSpec = Layout;
export type SimulationSpec = Simulation;

/** Every v2 field, defaulted: what the runtime reads. Absent collections are empty, absent singles are undefined. */
export interface SpecExtensions {
  params: Record<string, ParamDecl>;
  derived: Record<string, string>;
  /** `model.derived` values marked `chip: true`, drawn as chips in the figure; absent when there are none. */
  chips?: readonly DerivedChip[];
  simulation?: SimulationSpec;
  interaction: InteractionSpec[];
  layout?: LayoutSpec;
  presentation?: Presentation;
  claims: ClaimSpec[];
  citations: CitationSpec[];
}

/** Extensions of a plain v1 spec: nothing declared. */
export const NO_EXTENSIONS: SpecExtensions = {
  params: {},
  derived: {},
  interaction: [],
  claims: [],
  citations: [],
};

/** Applies the defaults to a parsed `ExtensionsSchema` result. O(fields). */
export function withDefaults(parsed: z.infer<typeof ExtensionsSchema>): SpecExtensions {
  const chips = derivedChips(parsed.derived);
  return {
    params: parsed.params ?? {},
    derived: derivedSources(parsed.derived),
    ...(chips.length === 0 ? {} : { chips }),
    ...(parsed.simulation === undefined ? {} : { simulation: parsed.simulation }),
    interaction: parsed.interaction ?? [],
    ...(parsed.layout === undefined ? {} : { layout: parsed.layout }),
    ...(parsed.presentation === undefined ? {} : { presentation: parsed.presentation }),
    claims: parsed.claims ?? [],
    citations: parsed.citations ?? [],
  };
}
