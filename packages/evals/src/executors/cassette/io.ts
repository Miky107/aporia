import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { caseSnapshotPath } from "../../runners/l1/snapshot-path";
import { CassetteSchema, type Cassette } from "./schema";

export type CassetteRead = { readonly ok: true; readonly cassette: Cassette } | { readonly ok: false; readonly reason: string };

export const cassettePath = caseSnapshotPath;

async function readText(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch {
    return undefined;
  }
}

function parse(text: string, path: string): CassetteRead {
  try {
    const parsed = CassetteSchema.safeParse(JSON.parse(text));
    return parsed.success ? { ok: true, cassette: parsed.data } : { ok: false, reason: `invalid cassette ${path}: ${parsed.error.issues[0]?.message ?? "schema"}` };
  } catch {
    return { ok: false, reason: `unreadable cassette ${path}` };
  }
}

/** Reads a cassette; a missing or malformed file is a value, never a throw. */
export async function readCassette(root: string, caseId: string): Promise<CassetteRead> {
  const path = cassettePath(root, caseId);
  const text = await readText(path);
  return text === undefined ? { ok: false, reason: `no cassette for ${caseId} at ${path}` } : parse(text, path);
}

export async function writeCassette(root: string, cassette: Cassette): Promise<string> {
  const path = cassettePath(root, cassette.caseId);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(cassette, null, 2)}\n`, "utf8");
  return path;
}
