import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { listYamlFilesRecursive } from "../../contracts/yaml-io";

/** The only fields L0 reads from a prompt file; every other key is ignored (the prompt format is owned elsewhere). */
const PromptHeaderSchema = z.looseObject({
  id: z.string().optional(),
  kind: z.string().optional(),
  promptVersion: z.number().int().optional(),
  evalSuite: z.string().optional(),
});

export interface PromptRef {
  readonly file: string;
  readonly id: string;
  readonly kind: string | undefined;
  readonly promptVersion: number | undefined;
  readonly evalSuite: string | undefined;
}

export type PromptFile = { readonly ok: true; readonly prompt: PromptRef } | { readonly ok: false; readonly file: string; readonly error: string };

/** Reads the header of every prompt (and fragment) under contracts/prompts, recursively; unreadable files are reported, not thrown. */
export async function readPromptHeaders(contractsDir: string): Promise<PromptFile[]> {
  const files = await listYamlFilesRecursive(join(contractsDir, "prompts"));
  return Promise.all(files.map(async (file) => readHeader(file)));
}

async function readHeader(file: string): Promise<PromptFile> {
  try {
    const parsed = PromptHeaderSchema.safeParse(parse(await readFile(file, "utf8")));
    if (!parsed.success) {
      return { ok: false, file, error: "not a YAML mapping" };
    }
    const header = parsed.data;
    const id = header.id ?? basename(file).replace(/\.ya?ml$/, "");
    return { ok: true, prompt: { file, id, kind: header.kind, promptVersion: header.promptVersion, evalSuite: header.evalSuite } };
  } catch (error) {
    return { ok: false, file, error: error instanceof Error ? error.message : String(error) };
  }
}
