import { schemaToZod } from "../schema/to-zod.js";
import { createResolver, loadDomainSchemas, type DomainSchema } from "../schema/domain.js";
import type { Generator } from "./types.js";

interface Converted {
  readonly entry: DomainSchema;
  readonly code: string;
  readonly deps: ReadonlySet<string>;
}

function convertAll(domain: readonly DomainSchema[]): readonly Converted[] {
  return domain.map((entry) => {
    const deps = new Set<string>();
    const code = schemaToZod(entry.schema, { resolveRef: createResolver(entry.schema, domain, deps) });
    return { entry, code, deps };
  });
}

/** Orders conversions so every schema comes after the schemas it references. */
function topoSort(items: readonly Converted[]): readonly Converted[] {
  const byConst = new Map(items.map((item) => [item.entry.constName, item]));
  const done = new Set<string>();
  const out: Converted[] = [];
  const visit = (item: Converted): void => {
    if (done.has(item.entry.constName)) return;
    done.add(item.entry.constName);
    [...item.deps].sort().forEach((dep) => {
      const next = byConst.get(dep);
      if (next !== undefined) visit(next);
    });
    out.push(item);
  };
  items.forEach(visit);
  return out;
}

function renderSchema({ entry, code }: Converted): string {
  const lines = [
    entry.schema.description !== undefined ? `/** ${entry.schema.description.replaceAll("*/", "* /")} */` : "",
    `export const ${entry.constName} = ${code};`,
    `export type ${entry.title} = z.infer<typeof ${entry.constName}>;`,
    "",
  ];
  return lines.filter((line, index) => line !== "" || index === lines.length - 1).join("\n");
}

function renderRegistry(domain: readonly DomainSchema[]): string {
  const rows = domain.map((entry) => `  ${entry.title}: ${entry.constName},`).join("\n");
  return `/** Every domain schema by title. */\nexport const SCHEMAS = {\n${rows}\n} as const;\n`;
}

export const schemasGenerator: Generator = {
  file: "schemas.ts",
  generate: (ctx) => {
    const domain = loadDomainSchemas(ctx);
    const ordered = topoSort(convertAll(domain));
    return [`import { z } from "zod";\n`, ...ordered.map(renderSchema), renderRegistry(domain)].join("\n");
  },
};
