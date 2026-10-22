// Dev host for the figure view (`pnpm --dir apps/mcp dev:host`, then http://localhost:5180). It serves the built view from
// dist/widget/ (run build:widget first) in an iframe and plays the host side of the MCP Apps bridge by hand: JSON-RPC 2.0
// over postMessage, `ui/initialize`, tool input and result, `figure_state`, resource reads, the Expand request and
// host-context changes. The figure answers from dev-host/fixtures.ts, so no server, store or model is involved.
//
// Toolbar (mirrored in the query): fixture, revealed (yes / no), theme, width (390 / desktop), and how engine chunks load
// (`stdio`: as MCP resource reads, `http`: by `<script src>` from assetsBase). URL-only: `chrome=0` hides the toolbar and
// log (clean screenshots), `locale=<tag>` sets `hostContext.locale`. The view document gets the CSP a host gives it:
// inline scripts and styles, the assets origin only under `http`, no connections and no frames.
import { Galleries } from "./dev-host/gallery.js";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { catalogFor } from "../src/scenes/catalogs.js";
import { setProblems } from "../src/scenes/display-state.js";
import { ensureRenderers } from "../src/scenes/renderers.js";
import { describeSpec, questionOf, withheldSpec } from "../src/scenes/truth.js";
import { problemsText, validateSpec } from "../src/scenes/validate.js";
import { TOOL } from "../src/shared/types.js";
import type {
  FigureState,
  FigureStateResult,
  Localization,
  Prediction,
  ShowMeta,
  ShowStructured,
} from "../src/shared/types.js";
import {
  AT,
  DEFAULT_FIXTURE,
  FIGURES,
  FIXTURES,
  isRecord,
  LOCALIZATIONS,
  type Fixture,
  type FigureEntry,
  type Json,
} from "./dev-host/fixtures.js";
import {
  actionOf,
  latestOf,
  liveOf,
  resetLive,
  updateLive,
  type LiveFigure,
} from "./dev-host/live.js";
import { pageHtml } from "./dev-host/page.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist", "widget");
const PORT = Number(process.env["PORT"] ?? 5180);
const galleries = new Galleries();
const PAGE_FIXTURES = Object.fromEntries(
  Object.entries(FIXTURES).map(([id, f]) => [id, { label: f.label }]),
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

/** The prediction the person said in chat, as aporia_record would attach it. */
const PREDICTION: Prediction = {
  kind: "direction",
  value: "up",
  label: "It goes up",
  provenance: "person",
  at: AT,
};

const sameVersion = (e: FigureEntry, args: Json): boolean =>
  e.project === args["project"] && e.figure === args["figure"] && e.version === args["version"];
/** A saved version: a fixture's, or one an update's patch saved. */
function entryOf(args: Json): FigureEntry | undefined {
  const fixture = [...FIGURES, ...galleries.entries].find((e) => sameVersion(e, args));
  if (fixture) return fixture;
  const live = liveOf(String(args["project"]), Number(args["figure"]));
  return live.patched.find((e) => sameVersion(e, args));
}
/** Figures without a question are always exploring; the others follow an update's reveal, else the toolbar's revealed. */
const stateFor = (e: FigureEntry, revealed: unknown, live?: LiveFigure): FigureState =>
  questionOf(e.spec) === undefined || revealed === "yes" || live?.revealed === true
    ? "exploring"
    : "question";
const localizationOf = (project: string): Localization =>
  LOCALIZATIONS[project] ??
  (project === "gallery"
    ? { locale: "es-CO", messages: { ...catalogFor("es-CO") } }
    : { locale: "en-US" });

/** The set a fixture narrates, without the values the server would refuse in this state (logged instead). */
function allowedSet(e: FigureEntry, asked: Pick<Fixture, "set">, state: FigureState): Json {
  const set = asked.set ?? {};
  const problems = setProblems(e.spec, set, state === "exploring");
  if (problems.length === 0) return Object.keys(set).length === 0 ? {} : { set };
  console.log(`aporia_show would refuse set while unrevealed:\n${problems.join("\n")}`);
  return {};
}

interface Look {
  readonly state: FigureState;
  readonly assetsBase: string | undefined;
  readonly fixture?: Fixture;
  readonly live?: LiveFigure;
}

/** The set and focus to draw: an update's once there is one, else the fixture's narrated step. */
const askedOf_ = (look: Look): Pick<Fixture, "set" | "focus"> =>
  look.live !== undefined && look.live.rev > 0
    ? {
        ...(look.live.set ? { set: look.live.set } : {}),
        ...(look.live.focus ? { focus: look.live.focus } : {}),
      }
    : {
        ...(look.fixture?.set ? { set: look.fixture.set } : {}),
        ...(look.fixture?.focus ? { focus: look.fixture.focus } : {}),
      };

function metaOf(e: FigureEntry, look: Look): ShowMeta {
  const { state, assetsBase } = look;
  const asked = askedOf_(look);
  return {
    project: e.project,
    figure: e.figure,
    version: e.version,
    spec: state === "exploring" ? e.spec : withheldSpec(e.spec),
    state,
    ...(state === "exploring" && questionOf(e.spec) !== undefined
      ? { prediction: PREDICTION }
      : {}),
    trail: [],
    added: e.added ?? [],
    display: "inline",
    localization: localizationOf(e.project),
    ...(assetsBase === undefined ? {} : { assetsBase }),
    ...allowedSet(e, asked, state),
    ...(asked.focus === undefined ? {} : { focus: [...asked.focus] }),
    rev: look.live?.rev ?? 0,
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

function figureReply(e: FigureEntry, look: Look): ToolReply {
  const structured: ShowStructured = {
    project: e.project,
    figure: e.figure,
    version: e.version,
    title: e.title,
    state: look.state,
    description: describeSpec(e.spec, look.state === "exploring", localizationOf(e.project)),
    ...askedOf(e, look.state),
    ...newerOf(e),
  };
  const text = `Fig. ${String(e.figure)} · v${String(e.version)} · ${e.title}`;
  return reply(text, { structuredContent: structured, _meta: metaOf(e, look) });
}

const assetsBaseOf = (assets: unknown, origin: string): string | undefined =>
  assets === "http" ? `${origin}/widget/assets/` : undefined;

/** view_log: the view's diagnostics, printed where the server would log them. */
function viewLogReply(args: Json): ToolReply {
  const detail = typeof args["detail"] === "string" ? args["detail"] : "";
  console.log(`view ${String(args["event"])} ${detail}`);
  return reply("ok");
}

/** The figure the page opened last: what `figure_state` with `latest` reads (a host that sent the view nothing). */
let lastShown: Json = {};

/** `figure_state`, the one tool the view calls: it saves the trail and answers with the figure as it stands. */
function toolReply(body: unknown, origin: string): ToolReply {
  const b = isRecord(body) ? body : {};
  const args = isRecord(b["arguments"]) ? b["arguments"] : {};
  if (b["name"] === TOOL.viewLog) return viewLogReply(args);
  if (b["name"] !== TOOL.figureState) return failure(`Unknown tool ${String(b["name"])}.`);
  const asked = entryOf(args["latest"] === true ? lastShown : args);
  if (!asked) return failure("No such figure version.");
  if (args["trail"] !== undefined)
    console.log(`figure_state saved trail ${JSON.stringify(args["trail"])}`);
  const live = liveOf(asked.project, asked.figure);
  const e = args["follow"] === true || args["latest"] === true ? latestOf(asked, live) : asked;
  const state = stateFor(e, b["revealed"], live);
  const result: FigureStateResult = {
    ...metaOf(e, { state, assetsBase: assetsBaseOf(b["assets"], origin), live }),
    revealed: state === "exploring",
    title: e.title,
    ...askedOf(e, state),
    ...newerOf(e),
  };
  return reply(e.title, { structuredContent: result });
}

/** The tool input and result the host sends when the view opens: `aporia_show` of the toolbar's fixture. */
function showReply(q: URLSearchParams, origin: string): { input: Json; result: ToolReply } {
  const fixture = { ...FIXTURES, ...galleries.fixtures }[q.get("fixture") ?? ""] ?? DEFAULT_FIXTURE;
  const input = { project: fixture.project, figure: fixture.figure, version: fixture.version };
  const e = entryOf(input);
  if (!e) return { input, result: failure("No such figure.") };
  resetLive(e.project, e.figure);
  lastShown = { project: e.project, figure: e.figure, version: e.version };
  const look = {
    state: stateFor(e, q.get("revealed")),
    assetsBase: assetsBaseOf(q.get("assets"), origin),
    fixture,
  };
  return { input, result: figureReply(e, look) };
}

/** aporia_update, played by the toolbar's buttons: changes the figure the view shows, which its poll then reads. */
function updateReply(body: unknown): ToolReply {
  const action = actionOf(body);
  const e = isRecord(body) ? entryOf(body) : undefined;
  if (!action || !e) return failure("Unknown update or figure.");
  const text = updateLive(e, action);
  console.log(`aporia_update ${text}`);
  return reply(text);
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

/** The tools the page posts to: `figure_state` from the view, aporia_update from the toolbar. */
const POSTS: Readonly<Record<string, (body: unknown, origin: string) => ToolReply>> = {
  "/tool": toolReply,
  "/update": (body) => updateReply(body),
};

async function route(req: IncomingMessage, url: URL, origin: string): Promise<Reply> {
  if (url.pathname === "/") {
    galleries.open(url.searchParams.get("gallery"));
    return {
      type: "text/html; charset=utf-8",
      body: pageHtml({ ...PAGE_FIXTURES, ...galleries.fixtures }),
    };
  }
  if (url.pathname === "/show") return json(showReply(url.searchParams, origin));
  const post = req.method === "POST" ? POSTS[url.pathname] : undefined;
  if (post) return json(post(await bodyOf(req), origin));
  if (url.pathname === "/widget/figure.html") {
    const csp = viewCsp(url.searchParams.get("assets") === "http" ? origin : undefined);
    return fileReply(join(DIST, "figure.html"), "text/html; charset=utf-8", {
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
