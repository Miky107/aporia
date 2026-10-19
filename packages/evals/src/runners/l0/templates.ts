import { z } from "zod";
import { listYamlFiles, readYamlAs } from "../../contracts/yaml-io";
import { DEFAULT_HOLES } from "./holes";

const RecordSchema = z.record(z.string(), z.unknown());

const TemplateFileSchema = z.looseObject({
  id: z.string().min(1),
  spec: RecordSchema,
  /** Optional hole values; the first entry is used when present. */
  examples: z.array(RecordSchema).default([]),
});

export interface TemplateDef {
  readonly id: string;
  readonly file: string;
  readonly spec: Readonly<Record<string, unknown>>;
  /** Hole values: template examples first, then built-in defaults. */
  readonly holes: Readonly<Record<string, unknown>>;
}

/** Loads `templates/*.yaml` and resolves the hole values for each one. */
export async function loadTemplates(templatesDir: string): Promise<TemplateDef[]> {
  const files = await listYamlFiles(templatesDir);
  return Promise.all(files.map(async (file) => {
    const parsed = await readYamlAs(file, TemplateFileSchema);
    return {
      id: parsed.id,
      file,
      spec: parsed.spec,
      holes: { ...DEFAULT_HOLES, ...parsed.examples[0] },
    };
  }));
}
