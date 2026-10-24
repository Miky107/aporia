import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { packageRoot } from "./playbooks.js";

export interface RuntimeIdentity {
  readonly serverVersion: string;
  readonly guidanceRevision: string;
  readonly capabilities: readonly string[];
}

/** Hash instruction sources, not generated files containing their own revision. */
export function guidanceRevision(root: string): string {
  const files: string[] = [];
  const visit = (dir: string): void => {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) visit(path);
      else if (!entry.name.endsWith(".test.ts")) files.push(path);
    }
  };
  visit("playbooks");
  visit("src/guide");
  files.push("scripts/guidance.ts", "scripts/build-skill.ts", "scripts/build-hosts.ts");
  const hash = createHash("sha256");
  for (const path of files.sort())
    hash.update(JSON.stringify([path, readFileSync(join(root, path), "utf8")]));
  return hash.digest("hex");
}

/** Source checkouts calculate live; packaged servers read the build's identity. */
export function runtimeIdentity(
  root = packageRoot(fileURLToPath(import.meta.url)),
): RuntimeIdentity {
  const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
    version: string;
  };
  const revision = existsSync(join(root, "scripts", "guidance.ts"))
    ? guidanceRevision(root)
    : (
        JSON.parse(readFileSync(join(root, "dist", "guidance.json"), "utf8")) as {
          guidanceRevision: string;
        }
      ).guidanceRevision;
  if (!/^[a-f0-9]{64}$/.test(revision)) throw new Error("invalid packaged guidance revision");
  return {
    serverVersion: version,
    guidanceRevision: revision,
    capabilities: [
      "continuation",
      "figure-review",
      "explicit-assistance",
      "session-snapshot",
      "compact-briefing",
    ],
  };
}

/** Compatibility is a client report, not proof of the host's installed files. */
export function guidanceCompatibility(
  identity: RuntimeIdentity,
  reported?: string,
): { status: "matching" | "mismatched" | "unreported"; recovery: string; reported?: string } {
  const status =
    reported === undefined
      ? "unreported"
      : reported === identity.guidanceRevision
        ? "matching"
        : "mismatched";
  const recovery =
    status === "mismatched"
      ? "This connection still uses the reported server version. Use its matching mode and task guides as one coherent instruction set. Refresh through supported host management and verify a fresh connection before claiming an upgrade. If a guide fails, recover it before authoring; do not silently skip it or mix revisions. Existing chats have not been verified to reload."
      : status === "unreported"
        ? "Loaded skill revision was not reported; installation compatibility is unverified."
        : "The reported skill revision matches; this is not installation proof.";
  return { status, recovery, ...(reported === undefined ? {} : { reported }) };
}
