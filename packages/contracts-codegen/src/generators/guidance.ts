import { exportConst, unionType } from "../emit/literal.js";
import { DEFAULT_GUIDANCE, guidanceProblems, loadGuidance } from "../guidance/load.js";
import { ContractError } from "../schema/types.js";
import type { Generator } from "./types.js";

const RESOLVER = `/** Generic resolver for the \`domains/{{epistemicType}}\` include: unknown or missing types fall back to \`_default\`. */
export function domainGuidance(epistemicType?: string | null): string {
  const found = epistemicType === undefined || epistemicType === null ? undefined : GUIDANCE_BY_TYPE[epistemicType as EpistemicType];
  return found?.text ?? GUIDANCE_DEFAULT.text;
}
`;

export const guidanceGenerator: Generator = {
  file: "guidance.ts",
  generate: (ctx) => {
    const all = loadGuidance(ctx);
    const problems = guidanceProblems(ctx, all);
    if (problems.length > 0) throw new ContractError(`domain guidance drift:\n- ${problems.join("\n- ")}`);
    const byType = all.filter((g) => g.id !== DEFAULT_GUIDANCE);
    return [
      `export type EpistemicType = ${unionType(byType.map((g) => g.id))};\n`,
      "export interface DomainGuidance {\n  readonly id: string;\n  readonly promptVersion: number;\n  readonly text: string;\n}\n",
      exportConst("EPISTEMIC_TYPES", "readonly EpistemicType[]", byType.map((g) => g.id)),
      "/** Guidance paragraphs by epistemic type (orientation only, never output skeletons). */",
      exportConst("GUIDANCE_BY_TYPE", "Readonly<Record<EpistemicType, DomainGuidance>>", Object.fromEntries(byType.map((g) => [g.id, g]))),
      exportConst("GUIDANCE_DEFAULT", "DomainGuidance", all.find((g) => g.id === DEFAULT_GUIDANCE)),
      RESOLVER,
    ].join("\n");
  },
};
