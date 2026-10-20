import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type FileMap = ReadonlyMap<string, string>;

/** Writes every file of the map into `dir`, creating it when needed. */
export function writeFiles(dir: string, files: FileMap): void {
  mkdirSync(dir, { recursive: true });
  files.forEach((content, name) => {
    writeFileSync(join(dir, name), content);
  });
}

const isGenerated = (name: string): boolean => name.endsWith(".ts") || name === "README.md";

/** Removes previously generated files so renamed outputs do not linger. */
export function clearGenerated(dir: string): void {
  mkdirSync(dir, { recursive: true });
  readdirSync(dir)
    .filter(isGenerated)
    .forEach((name) => {
      rmSync(join(dir, name));
    });
}

/** Reads the generated files of `dir` into a map; missing dir yields an empty map. */
export function readGenerated(dir: string): FileMap {
  try {
    const names = readdirSync(dir).filter(isGenerated).sort();
    return new Map(names.map((name) => [name, readFileSync(join(dir, name), "utf8")]));
  } catch {
    return new Map();
  }
}
