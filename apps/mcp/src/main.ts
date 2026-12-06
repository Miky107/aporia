import { configuredAssetRoots } from "./assets/config.js";
// Process entry. Stdio is the default: the client that launches aporia owns stdin and stdout, so nothing else may write there.
// --http or PORT serves Streamable HTTP instead; the rules for that live in transport/http.ts.
import { createServer } from "node:http";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { createFsStore } from "./adapters/fs-store.js";
import { packageRoot } from "./guide/playbooks.js";
import { systemClock } from "./ports/clock.js";
import { ensureRenderers } from "./scenes/renderers.js";
import { createAporiaServer, type AporiaServerOptions } from "./server.js";
import { allowedHostsOf, createHttpHandler, httpSettings } from "./transport/http.js";
import { orcaVisual } from "./ui/orca-visual.js";

async function main(): Promise<void> {
  const env = process.env;
  const home = env.APORIA_HOME ?? join(homedir(), ".aporia");
  const store = createFsStore(home);
  if (process.argv[2] === "--orca-visual") {
    const directive = await orcaVisual(store, env.ORCA_CHAT_SCRATCH_DIR, process.argv.slice(3));
    process.stdout.write(`${directive}\n`);
    return;
  }
  await ensureRenderers();
  if (!process.argv.includes("--http") && env.PORT === undefined) {
    await createAporiaServer({
      store,
      clock: systemClock,
      home,
      assetRoots: configuredAssetRoots(env.APORIA_ASSET_ROOTS),
    }).connect(new StdioServerTransport());
    return;
  }
  const settings = httpSettings(env);
  const options: AporiaServerOptions = {
    store,
    clock: systemClock,
    home,
    assetsBase: settings.assetsBase,
    publicUrl: settings.publicUrl,
  };
  const assetRoot = join(packageRoot(fileURLToPath(import.meta.url)), "dist", "widget", "assets");
  const listener = createHttpHandler(options, {
    token: settings.token,
    assetRoot,
    allowedHosts: allowedHostsOf(settings),
  });
  createServer(listener).listen(settings.port, settings.host, () => {
    process.stderr.write(
      `aporia MCP listening on ${settings.host}:${String(settings.port)} at /mcp\n`,
    );
  });
}

main().catch((error: unknown) => {
  process.stderr.write(`aporia: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
