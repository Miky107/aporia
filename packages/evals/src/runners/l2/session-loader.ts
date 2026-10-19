import { listYamlFiles, readYamlAs } from "../../contracts/yaml-io";
import { GoldenSessionSchema, type GoldenSession } from "./session-schema";

/** Loads every golden session under `sessionsDir`. A missing folder means no sessions. */
export async function loadSessions(sessionsDir: string): Promise<GoldenSession[]> {
  const files = await listYamlFiles(sessionsDir);
  const sessions = await Promise.all(files.map(async (file) => readYamlAs(file, GoldenSessionSchema)));
  assertUniqueIds(sessions);
  return sessions;
}

function assertUniqueIds(sessions: readonly GoldenSession[]): void {
  const seen = new Set<string>();
  for (const session of sessions) {
    if (seen.has(session.id)) {
      throw new Error(`Duplicate golden session id ${session.id}`);
    }
    seen.add(session.id);
  }
}
