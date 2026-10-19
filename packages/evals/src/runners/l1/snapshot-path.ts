import { join } from "node:path";

/** Maps a case id `<task>/<slug>` to `<root>/<task>/<slug>.json`. Shared by fixtures and recordings. */
export function caseSnapshotPath(root: string, caseId: string): string {
  return `${join(root, caseId)}.json`;
}
