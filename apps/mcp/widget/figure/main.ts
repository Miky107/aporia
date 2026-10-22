// Entry of the versioned figure resource: connects to the host and hands every host event to the shell. The view only draws.
// Hosts differ in what they hand a view (decision 003, docs/UX.md §9): the MCP Apps tool result, OpenAI's `window.openai`
// globals, only the tool's arguments, or nothing. Each path ends in the same figure; diagnostics go to the server log.
import { App } from "@modelcontextprotocol/ext-apps";

import {
  hostPortOf,
  installThemeCss,
  onSchemeChange,
  prefersReducedMotion,
} from "../shared/host.js";
import { BASE_CSS, installCss } from "../shared/styles.js";
import { viewDiag } from "./live/diag.js";
import { hintOfInput } from "./live/recover.js";
import { FigureShell } from "./shell.js";
import { FIGURE_CSS } from "./view/styles.js";

/** How long the view waits for a tool result before it reads back the figure this server last showed. */
const LATEST_AFTER_MS = 1500;

declare const __APORIA_VERSION__: string;
const app = new App({ name: "aporia-figure", version: __APORIA_VERSION__ });
installThemeCss(document);
installCss(document, "aporia-base", BASE_CSS);
installCss(document, "aporia-figure", FIGURE_CSS);
const port = hostPortOf(app);
const diag = viewDiag(port);
const shell = new FigureShell({
  doc: document,
  port,
  reducedMotion: prefersReducedMotion(),
  diag,
});
document.getElementById("aporia-boot")?.remove();
app.addEventListener("toolinput", () => {
  shell.input();
});
app.addEventListener("toolresult", (result) => {
  shell.result(result);
});
app.addEventListener("hostcontextchanged", () => {
  shell.hostChanged();
});
onSchemeChange(() => {
  shell.hostChanged();
});
app.onteardown = () => {
  shell.teardown();
  return {};
};

/** OpenAI-style hosts (ChatGPT, Codex) also expose the tool's arguments and result on `window.openai`. */
interface OpenAiGlobals {
  readonly toolInput?: unknown;
  readonly toolOutput?: unknown;
  readonly toolResponseMetadata?: unknown;
}
const openAi = (): OpenAiGlobals | undefined => (window as { openai?: OpenAiGlobals }).openai;

/** Reads `window.openai` on every set_globals: the result when it is there, else the figure its arguments name. */
const fromOpenAi = (): void => {
  const g = openAi();
  if (!g) return;
  if (g.toolOutput != null || g.toolResponseMetadata != null) {
    shell.result({ structuredContent: g.toolOutput, _meta: g.toolResponseMetadata });
    return;
  }
  const hint = hintOfInput(g.toolInput);
  if (hint && !shell.hasFigure) void shell.resume(hint, "tool-input");
};
window.addEventListener("openai:set_globals", fromOpenAi);

/** What the view learned about its host on connecting, for the server log. */
function connectedDetail(): string {
  const host = app.getHostVersion();
  const ctx = app.getHostContext();
  const g = openAi();
  const globals = g ? Object.keys(g).filter((k) => (g as Record<string, unknown>)[k] != null) : [];
  return [
    `host=${host ? `${host.name}/${host.version}` : "?"}`,
    `caps=${Object.keys(app.getHostCapabilities() ?? {}).join(",")}`,
    `mode=${ctx?.displayMode ?? "?"}`,
    `openai=${g ? `yes{${globals.slice(0, 8).join(",")}}` : "no"}`,
  ].join(" ");
}

void app.connect().then(() => {
  diag("connected", connectedDetail());
  shell.hostChanged();
  fromOpenAi();
  setTimeout(() => {
    if (!shell.hasFigure) void shell.resume({}, "latest");
  }, LATEST_AFTER_MS);
});
