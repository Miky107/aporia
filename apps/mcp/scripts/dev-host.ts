// Dev host for the MCP Apps views (`pnpm --dir apps/mcp dev:host`, then http://localhost:5180). It serves the built
// views from dist/widget/ (run build:widget first) in an iframe and plays the host side of the MCP Apps bridge by hand:
// JSON-RPC 2.0 over postMessage, `ui/initialize`, tool input and result, tool calls, resource reads, display modes and
// host-context changes. Tools answer from dev-host/fixtures.ts, so no server, store or model is involved.
//
// Toolbar (mirrored in the query): fixture, figure state, theme, width (390 / desktop), display mode, and how engine
// chunks load (`stdio`: as MCP resource reads, `http`: by `<script src>` from assetsBase). URL-only: `chrome=0` hides the
// toolbar and log (clean screenshots), `locale=<tag>` sets `hostContext.locale`. The view documents get the CSP a host
// gives them: inline scripts and styles, the assets origin only under `http`, no connections and no frames.
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { PROJECT_VIEWS } from "../src/domain/snapshot.js";
import { ensureRenderers } from "../src/scenes/renderers.js";
import { describeSpec, questionOf, truthOf, withheldSpec } from "../src/scenes/truth.js";
import { problemsText, validateSpec } from "../src/scenes/validate.js";
import { TOOL } from "../src/shared/types.js";
import type {
  FigureState,
  FigureStateResult,
  Localization,
  NodeKind,
  Prediction,
  ProjectSnapshot,
  ProjectView,
  ShowMeta,
  ShowStructured,
} from "../src/shared/types.js";
import {
  AT,
  DEFAULT_FIXTURE,
  FIGURES,
  FIXTURES,
  isRecord,
  PROJECTS,
  type FigureEntry,
  type Json,
} from "./dev-host/fixtures.js";
import { pageHtml } from "./dev-host/page.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist", "widget");
const PORT = Number(process.env["PORT"] ?? 5180);
const PAGE_FIXTURES = Object.fromEntries(
  Object.entries(FIXTURES).map(([id, f]) => [id, { label: f.label, view: f.view }]),
);

// ---------------------------------------------------------------------------------------------------------------------
// The tools, as the server would answer them.

interface ToolReply {
  readonly content: { type: "text"; text: string }[];
  readonly structuredContent?: unknown;
  readonly _meta?: unknown;
  readonly isError?: boolean;
}

const reply = (text: string, extra: Omit<ToolReply, "content"> = {}): ToolReply => ({
  content: [{ type: "text", text }],
  ...extra,
});
const failure = (text: string): ToolReply => reply(text, { isError: true });

const STATES: readonly FigureState[] = ["question", "predicted", "exploring"];
const PREDICTION: Prediction = {
  kind: "direction",
  value: "up",
  label: "It goes up",
  provenance: "person-figure",
  at: AT,
};
const VIEW_KINDS: Readonly<Record<ProjectView, readonly NodeKind[] | "all">> = {
  map: "all",
  hypotheses: ["hypothesis", "prediction", "question"],
  claims: ["claim", "evidence", "source"],
  decisions: ["decision", "assumption"],
  objections: ["objection"],
  coverage: [],
};

const entryOf = (args: Json): FigureEntry | undefined =>
  FIGURES.find(
    (e) =>
      e.project === args["project"] && e.figure === args["figure"] && e.version === args["version"],
  );
/** Figures without a question are always exploring; the others take the toolbar's state. */
const stateFor = (e: FigureEntry, wanted: unknown): FigureState =>
  questionOf(e.spec) === undefined ? "exploring" : (STATES.find((s) => s === wanted) ?? "question");
const localizationOf = (project: string): Localization =>
  PROJECTS[project]?.localization ?? { locale: "en-US" };

function metaOf(e: FigureEntry, state: FigureState, assetsBase: string | undefined): ShowMeta {
  return {
    project: e.project,
    figure: e.figure,
    version: e.version,
    spec: state === "exploring" ? e.spec : withheldSpec(e.spec),
    state,
    ...(state === "predicted" ? { prediction: PREDICTION } : {}),
    trail: [],
    added: e.added ?? [],
    display: "inline",
    localization: localizationOf(e.project),
    ...(assetsBase === undefined ? {} : { assetsBase }),
  };
}

const askedOf = (
  e: FigureEntry,
  state: FigureState,
): Pick<ShowStructured, "question" | "expects"> => {
  const q = state === "question" ? questionOf(e.spec) : undefined;
  return q === undefined
    ? {}
    : { question: q.text, ...(q.expects === undefined ? {} : { expects: q.expects }) };
};
const newerOf = (e: FigureEntry): Pick<ShowStructured, "newerVersion"> =>
  e.newerVersion === undefined ? {} : { newerVersion: e.newerVersion };

function figureReply(
  e: FigureEntry,
  state: FigureState,
  assetsBase: string | undefined,
): ToolReply {
  const structured: ShowStructured = {
    project: e.project,
    figure: e.figure,
    version: e.version,
    title: e.title,
    state,
    description: describeSpec(e.spec, state === "exploring", localizationOf(e.project)),
    ...askedOf(e, state),
    ...newerOf(e),
  };
  const text = `Fig. ${String(e.figure)} · v${String(e.version)} · ${e.title}`;
  return reply(text, { structuredContent: structured, _meta: metaOf(e, state, assetsBase) });
}

/** The project read through `view`, its figures in the toolbar's state like the open figure. O(nodes + figures). */
function snapshotFor(
  project: string,
  view: ProjectView,
  wanted: unknown,
): ProjectSnapshot | undefined {
  const snap = PROJECTS[project];
  if (!snap) return undefined;
  const kinds = VIEW_KINDS[view];
  const figures = snap.figures.map((f) => {
    const e = entryOf({ project, figure: f.figure, version: f.version });
    return e ? { ...f, state: stateFor(e, wanted) } : f;
  });
  return {
    ...snap,
    nodes: kinds === "all" ? snap.nodes : snap.nodes.filter((n) => kinds.includes(n.kind)),
    figures,
    view,
  };
}

interface ToolCall {
  readonly args: Json;
  readonly state: unknown;
  readonly assetsBase: string | undefined;
}

const TOOLS: Readonly<Record<string, (c: ToolCall) => ToolReply>> = {
  [TOOL.figureCommit]: ({ args }) => {
    const e = entryOf(args);
    console.log(`figure_commit ${JSON.stringify(args["prediction"])}`);
    return e
      ? reply("Revealed.", {
          structuredContent: { revealed: true, truth: truthOf(e.spec, localizationOf(e.project)) },
        })
      : failure("No such figure version.");
  },
  [TOOL.figureState]: ({ args, state, assetsBase }) => {
    const e = entryOf(args);
    if (!e) return failure("No such figure version.");
    if (args["trail"] !== undefined)
      console.log(`figure_state saved trail ${JSON.stringify(args["trail"])}`);
    const s = stateFor(e, state);
    const result: FigureStateResult = {
      ...metaOf(e, s, assetsBase),
      title: e.title,
      ...askedOf(e, s),
      ...newerOf(e),
    };
    return reply(e.title, { structuredContent: result });
  },
  [TOOL.projectGet]: ({ args, state }) => {
    const view = PROJECT_VIEWS.find((v) => v === args["view"]) ?? "map";
    const snap = snapshotFor(String(args["project"]), view, state);
    return snap ? reply(snap.title, { structuredContent: snap }) : failure("No such project.");
  },
};

const assetsBaseOf = (assets: unknown, origin: string): string | undefined =>
  assets === "http" ? `${origin}/widget/assets/` : undefined;

function toolReply(body: unknown, origin: string): ToolReply {
  const b = isRecord(body) ? body : {};
  const tool = TOOLS[String(b["name"])];
  if (!tool) return failure(`Unknown tool ${String(b["name"])}.`);
  return tool({
    args: isRecord(b["arguments"]) ? b["arguments"] : {},
    state: b["state"],
    assetsBase: assetsBaseOf(b["assets"], origin),
  });
}

/** The tool input and result the host sends when the view opens: `aporia_show` or `aporia_project`. */
function showReply(q: URLSearchParams, origin: string): { input: Json; result: ToolReply } {
  const fx = FIXTURES[q.get("fixture") ?? ""] ?? DEFAULT_FIXTURE;
  if (fx.view === "project") {
    const snap = snapshotFor(fx.project, "map", q.get("state"));
    return {
      input: { project: fx.project },
      result: snap ? reply(snap.title, { structuredContent: snap }) : failure("No such project."),
    };
  }
  const input = { project: fx.project, figure: fx.figure, version: fx.version };
  const e = entryOf(input);
  return {
    input,
    result: e
      ? figureReply(e, stateFor(e, q.get("state")), assetsBaseOf(q.get("assets"), origin))
      : failure("No such figure."),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// The HTTP server.

interface Reply {
  readonly status?: number;
  readonly type: string;
  readonly body: string;
  readonly headers?: Readonly<Record<string, string>>;
}

const json = (value: unknown): Reply => ({ type: "application/json", body: JSON.stringify(value) });
const notFound = (body: string): Reply => ({
  status: 404,
  type: "text/plain; charset=utf-8",
  body,
});

/** The CSP a host gives a view: inline code, scripts from the assets origin when there is one, nothing else. O(1). */
const viewCsp = (origin: string | undefined): string =>
  [
    "default-src 'none'",
    `script-src 'unsafe-inline'${origin === undefined ? "" : ` ${origin}`}`,
    "style-src 'unsafe-inline'",
    "img-src data: blob:",
    "font-src data:",
    "connect-src 'none'",
    "frame-src 'none'",
  ].join("; ");

async function fileReply(
  path: string,
  type: string,
  headers: Readonly<Record<string, string>> = {},
): Promise<Reply> {
  try {
    return { type, body: await readFile(path, "utf8"), headers };
  } catch {
    return notFound(`${path} is missing: run \`pnpm --dir apps/mcp build:widget\` first.`);
  }
}

async function bodyOf(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk as Uint8Array));
  const text = Buffer.concat(chunks).toString("utf8");
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

async function route(req: IncomingMessage, url: URL, origin: string): Promise<Reply> {
  if (url.pathname === "/")
    return { type: "text/html; charset=utf-8", body: pageHtml(PAGE_FIXTURES) };
  if (url.pathname === "/show") return json(showReply(url.searchParams, origin));
  if (url.pathname === "/tool" && req.method === "POST")
    return json(toolReply(await bodyOf(req), origin));
  const view = /^\/widget\/(figure|project)\.html$/.exec(url.pathname)?.[1];
  if (view !== undefined) {
    const csp = viewCsp(url.searchParams.get("assets") === "http" ? origin : undefined);
    return fileReply(join(DIST, `${view}.html`), "text/html; charset=utf-8", {
      "content-security-policy": csp,
    });
  }
  const asset = /^\/widget\/assets\/([\w.-]+\.js)$/.exec(url.pathname)?.[1];
  if (asset !== undefined)
    return fileReply(join(DIST, "assets", asset), "text/javascript", {
      "access-control-allow-origin": "*",
    });
  return notFound("Not found.");
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const origin = `http://${req.headers.host ?? `localhost:${String(PORT)}`}`;
  const r = await route(req, new URL(req.url ?? "/", origin), origin).catch((error: unknown) => ({
    status: 500,
    type: "text/plain; charset=utf-8",
    body: String(error),
  }));
  res.writeHead(r.status ?? 200, {
    "content-type": r.type,
    "cache-control": "no-store",
    ...("headers" in r ? r.headers : {}),
  });
  res.end(r.body);
}

/** Warns about any fixture spec the server would refuse to show, so the dev host never drifts from the contract. */
function checkFixtures(): void {
  for (const e of FIGURES) {
    const problems = validateSpec(e.spec);
    if (problems.length > 0)
      console.warn(
        `WARN ${e.project} Fig. ${String(e.figure)} v${String(e.version)}:\n${problemsText(problems)}`,
      );
  }
}

async function main(): Promise<void> {
  await ensureRenderers();
  checkFixtures();
  createServer((req, res) => {
    void handle(req, res);
  }).listen(PORT, () => {
    console.log(`Aporia dev host on http://localhost:${String(PORT)} (views from ${DIST})`);
  });
}

void main();
