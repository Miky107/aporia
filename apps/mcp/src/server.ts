// The MCP server: six model tools, three app-only tools the widgets call, and the two widget resources. Transports live in
// main.ts; this module knows the store, the clock and where the package lives, and nothing about sockets.
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/server";
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";
import { createPlaybooks, packageRoot } from "./guide/playbooks.js";
import { registerPrompts } from "./prompts.js";
import type { Clock } from "./ports/clock.js";
import type { ProjectStore } from "./ports/store.js";
import { loadLibrary } from "./scenes/library.js";
import { type ToolDeps, type ToolSpec } from "./tools/context.js";
import { beginTool } from "./tools/begin.js";
import { figureCommitTool } from "./tools/figure-commit.js";
import { figureStateTool } from "./tools/figure-state.js";
import { guideTool } from "./tools/guide.js";
import { projectTool } from "./tools/project.js";
import { projectGetTool } from "./tools/project-get.js";
import { recallTool } from "./tools/recall.js";
import { recordTool } from "./tools/record.js";
import { showTool } from "./tools/show.js";
import { registerWidgetResources } from "./ui/index.js";

/** Read by the model at connection time; it says what the server is for and the order of work. */
export const INSTRUCTIONS =
  "Aporia helps a person learn, discover, create, build or diagnose by predicting before seeing. Start with aporia_begin " +
  "(a goal and optional locale, or a project slug), then follow the playbook it returns. aporia_guide explains scene " +
  "representations and flows. aporia_show asks a figure's question first; the truth appears only after the person predicts, " +
  "so never state it early. Keep the graph current with aporia_record, read it with aporia_project, find past work with aporia_recall.";

export interface AporiaServerOptions {
  readonly store: ProjectStore;
  readonly clock: Clock;
  readonly home: string;
  /** Where the widget loads engine chunks from, e.g. https://host/assets/. */
  readonly assetsBase?: string | undefined;
  /** The exact connector URL of a remote server, e.g. https://host/mcp; sets the widget's sandbox domain. */
  readonly publicUrl?: string | undefined;
}

/** Registers a tool; the SDK parses each call against the tool's own object schema before the handler runs. */
function register<Shape extends z.ZodRawShape>(server: McpServer, spec: ToolSpec<Shape>): void {
  const config = {
    title: spec.title,
    description: spec.description,
    inputSchema: z.object(spec.shape),
  };
  const handler = (input: z.infer<z.ZodObject<Shape>>) => spec.handler(input);
  if (spec.ui === undefined && spec.appOnly !== true) {
    server.registerTool(spec.name, config, handler);
    return;
  }
  if (spec.ui === undefined)
    throw new Error(`${spec.name} is app-only and needs a widget resource`);
  const visibility = spec.appOnly === true ? ["app"] : ["model", "app"];
  registerAppTool(
    server,
    spec.name,
    { ...config, _meta: { ui: { resourceUri: spec.ui, visibility } } },
    handler,
  );
}

export function createAporiaServer(options: AporiaServerOptions): McpServer {
  const root = packageRoot(fileURLToPath(import.meta.url));
  const deps: ToolDeps = {
    store: options.store,
    clock: options.clock,
    home: options.home,
    playbooks: createPlaybooks(root),
    library: loadLibrary(root),
    assetsBase: options.assetsBase,
  };
  const server = new McpServer(
    { name: "aporia", version: "0.1.0" },
    { instructions: INSTRUCTIONS },
  );
  register(server, beginTool(deps));
  register(server, guideTool(deps));
  register(server, showTool(deps));
  register(server, recordTool(deps));
  register(server, projectTool(deps));
  register(server, recallTool(deps));
  register(server, figureCommitTool(deps));
  register(server, figureStateTool(deps));
  register(server, projectGetTool(deps));
  registerPrompts(server);
  registerWidgetResources(server, {
    assetsBase: options.assetsBase,
    publicUrl: options.publicUrl,
    widgetDir: `${join(root, "dist", "widget")}/`,
  });
  return server;
}
