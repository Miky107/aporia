import { createTwoFilesPatch } from "diff";
import type { FileMap } from "../io/files.js";

/** Unified diffs (one per differing file) between the expected and the on-disk generated files. */
export function diffFiles(expected: FileMap, actual: FileMap): readonly string[] {
  const names = [...new Set([...expected.keys(), ...actual.keys()])].sort();
  return names.flatMap((name) => {
    const want = expected.get(name);
    const have = actual.get(name);
    if (want === have) return [];
    return [createTwoFilesPatch(`generated/${name} (on disk)`, `generated/${name} (regenerated)`, have ?? "", want ?? "", undefined, undefined, { context: 2 })];
  });
}
