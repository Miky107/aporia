// Puts the POSIX launcher (launcher/aporia.sh) into a plugin stage as server/launch.sh, next to the bundled server it
// falls back to, with the version it downloads and the sums it checks. Shared by the Claude and Codex plugin builds.
import { chmod, copyFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

/** The launcher's path inside a plugin, relative to the plugin root. */
export const LAUNCHER = "server/launch.sh";

/**
 * Copies the launcher, VERSION and SHA256SUMS (dist/bin, from `pnpm binary`) into `<stage>/server`. Without sums, as in
 * a local build that skipped the executables, the launcher goes straight to Node. Returns whether the sums were found.
 */
export async function stageLauncher(
  root: string,
  stage: string,
  version: string,
): Promise<boolean> {
  const server = join(stage, "server");
  await copyFile(join(root, "launcher", "aporia.sh"), join(server, "launch.sh"));
  await chmod(join(server, "launch.sh"), 0o755);
  await writeFile(join(server, "VERSION"), `${version}\n`);
  const sums = join(root, "dist", "bin", "SHA256SUMS");
  const found = await stat(sums).then(
    () => true,
    () => false,
  );
  if (found) await copyFile(sums, join(server, "SHA256SUMS"));
  return found;
}
