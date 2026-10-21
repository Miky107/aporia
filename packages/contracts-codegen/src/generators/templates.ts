import { exportConst, unionType } from "../emit/literal.js";
import { parseTemplates } from "../templates/parse.js";
import type { Generator } from "./types.js";

const TYPES = `export type TemplateHoleType = "expression" | "number" | "integer" | "string";

export interface TemplateHole {
  readonly type: TemplateHoleType;
  /** Inclusive bounds of a number or integer hole. */
  readonly range?: readonly [number, number];
  /** Allowed values of a string hole. */
  readonly enum?: readonly string[];
  readonly description?: string;
}

export interface TemplateDef {
  readonly id: TemplateId;
  readonly version: number;
  readonly title: string;
  readonly description?: string;
  readonly modelKind?: "function";
  /** Holes the request supplies, by name. Derived names are never declared here. */
  readonly holes: Readonly<Record<string, TemplateHole>>;
  /** SceneSpec with placeholders; core expands it into a validated spec. */
  readonly spec: Readonly<Record<string, unknown>>;
}

export interface TemplateCatalog {
  readonly version: number;
  readonly limits: { readonly maxExpressionChars: number; readonly maxSlices: number };
  /** Names the expander computes; templates use them as placeholders but never declare them. */
  readonly derivedHoles: Readonly<Record<string, string>>;
  readonly templates: readonly TemplateId[];
}
`;

export const templatesGenerator: Generator = {
  file: "templates.ts",
  generate: (ctx) => {
    const { catalog, templates } = parseTemplates(
      ctx.load("templates/_catalog.yaml"),
      ctx.loadDir("templates", ".yaml"),
    );
    const ids = templates.map((t) => t.id);
    return [
      `${TYPES}\n`,
      `export type TemplateId = ${unionType(ids)};\n\n`,
      exportConst("TEMPLATE_CATALOG", "TemplateCatalog", catalog),
      "\n",
      exportConst(
        "TEMPLATES",
        "Readonly<Record<TemplateId, TemplateDef>>",
        Object.fromEntries(templates.map((t) => [t.id, t])),
      ),
    ].join("");
  },
};
