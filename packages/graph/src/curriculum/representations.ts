import { expandTemplate } from "@aporia/core";
import type { RepairNote, RepresentationChoice } from "./types.js";

// A representation is kept only if its concept exists and core accepts the template with those params (ADR-035, SPEC-15).
export function checkRepresentations(
  choices: readonly RepresentationChoice[],
  keys: ReadonlySet<string>,
): { readonly valid: RepresentationChoice[]; readonly repairs: RepairNote[] } {
  const valid: RepresentationChoice[] = [];
  const repairs: RepairNote[] = [];
  for (const choice of choices) {
    if (!keys.has(choice.conceptKey)) {
      repairs.push({ code: "unknown_representation_concept", subject: choice.conceptKey });
      continue;
    }
    const result = expandTemplate({ id: choice.templateId, params: choice.params });
    if (result.ok) valid.push(choice);
    else
      repairs.push({
        code: "template_rejected",
        subject: `${choice.conceptKey}:${choice.templateId}`,
      });
  }
  return { valid, repairs };
}
