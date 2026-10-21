import { withHeader } from "./emit/header.js";
import { commonGenerator } from "./generators/common.js";
import { expressionGenerator } from "./generators/expression.js";
import { primitivesGenerator } from "./generators/primitives.js";
import { schemasGenerator } from "./generators/schemas.js";
import { templatesGenerator } from "./generators/templates.js";
import type { Generator, GeneratorContext } from "./generators/types.js";
import { GENERATED_README } from "./emit/readme.js";
import type { FileMap } from "./io/files.js";

/** Declarative list of every output file; adding a generator here is the only wiring needed. */
export const GENERATORS: readonly Generator[] = [
  commonGenerator,
  schemasGenerator,
  primitivesGenerator,
  expressionGenerator,
  templatesGenerator,
];

const INDEX_FILE = "index.ts";

function indexBody(files: readonly string[]): string {
  return (
    files.map((file) => `export * from "./${file.replace(/\.ts$/, "")}.js";`).join("\n") + "\n"
  );
}

/** Runs the generators (in parallel) and returns file name -> final content, header and index included. */
export async function runPipeline(
  ctx: GeneratorContext,
  generators: readonly Generator[] = GENERATORS,
): Promise<FileMap> {
  const bodies = await Promise.all(
    generators.map(async (g) => [g.file, await g.generate(ctx)] as const),
  );
  const files = new Map(bodies.map(([file, body]) => [file, withHeader(body)]));
  files.set(INDEX_FILE, withHeader(indexBody(generators.map((g) => g.file))));
  files.set("README.md", GENERATED_README);
  return new Map([...files].sort(([a], [b]) => (a < b ? -1 : 1)));
}
