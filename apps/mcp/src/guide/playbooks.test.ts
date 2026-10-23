import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { MODE_NAMES } from "../domain/types.js";
import { createPlaybooks, FLOWS, SHARED } from "./playbooks.js";

const root = fileURLToPath(new URL("../..", import.meta.url));
it("keeps every unread guide coherent after replacement and removal of its installation", async () => {
  const dir = await mkdtemp(join(tmpdir(), "aporia-guide-snapshot-"));
  try {
    await cp(join(root, "playbooks"), join(dir, "playbooks"), { recursive: true });
    const original = createPlaybooks(root);
    const session = createPlaybooks(dir);
    await writeFile(join(dir, "playbooks/shared/moves.md"), "Replacement guidance");
    const replacement = createPlaybooks(dir);
    expect(replacement.shared("moves")).toBe("Replacement guidance");
    await rm(join(dir, "playbooks"), { recursive: true });
    for (const mode of MODE_NAMES) expect(session.mode(mode)).toBe(original.mode(mode));
    for (const shared of SHARED) expect(session.shared(shared)).toBe(original.shared(shared));
    for (const flow of FLOWS) expect(session.flow(flow)).toBe(original.flow(flow));
    expect(session.shared()).toBe(original.shared());
    expect(session.flow("missing")).toBeUndefined();
    expect(() => createPlaybooks(dir)).toThrow();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
