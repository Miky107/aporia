import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getDefaultEnvironment } from "@modelcontextprotocol/client/stdio";

export function orcaExport(
  server: string,
  home: string,
  project: string,
  figure: number,
): SpawnSyncReturns<string> {
  return spawnSync(process.execPath, [server, "--orca-visual", project, String(figure)], {
    env: { ...getDefaultEnvironment(), APORIA_HOME: home, ORCA_CHAT_SCRATCH_DIR: home },
    encoding: "utf8",
    timeout: 15_000,
  });
}

export async function orcaState(
  server: string,
  home: string,
  project: string,
  figure = 1,
): Promise<{ file: string; state: Record<string, unknown> }> {
  const result = orcaExport(server, home, project, figure);
  if (result.status !== 0) throw new Error(result.stderr || "Orca export failed");
  const file = /^::orca-visual\{file="(aporia-[a-f0-9-]+\.html)"\}$/.exec(
    result.stdout.trim(),
  )?.[1];
  if (!file) throw new Error("Orca export did not return an inline visual directive");
  const html = await readFile(join(home, file), "utf8");
  const payload = /<script type="application\/json" id="aporia-state">(.*?)<\/script>/s.exec(
    html,
  )?.[1];
  if (!payload || !html.includes('id="aporia-viewer"'))
    throw new Error("Orca export is missing its figure state or embedded viewer");
  if (Buffer.byteLength(html) > 512_000) throw new Error("Orca export exceeds the HTML size limit");
  return { file, state: JSON.parse(payload) as Record<string, unknown> };
}
