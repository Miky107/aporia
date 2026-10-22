// The widget's view of the MCP Apps host: one small port over `App`, so the figure and project code never touch the
// SDK directly (and tests and the dev host can stand in for it).
import {
  type App,
  applyDocumentTheme,
  applyHostFonts,
  type McpUiDisplayMode,
  type McpUiHostContext,
} from "@modelcontextprotocol/ext-apps";
import { isRecord } from "./read.js";
import { hostVariables, themeCss, themeOf } from "./theme.js";
import type { ToolResultLike } from "./tool-result.js";

export interface HostPort {
  callTool(name: string, args: Record<string, unknown>): Promise<ToolResultLike>;
  /** A short first-person message into the host's conversation. */
  sendText(text: string): Promise<void>;
  /** What the model should know about the figure now; replaces the previous context. */
  updateContext(text: string): Promise<void>;
  /** Resolves to the mode the host granted. */
  requestDisplay(mode: McpUiDisplayMode): Promise<McpUiDisplayMode | undefined>;
  context(): McpUiHostContext | undefined;
  /** Text of one of this server's resources, when the host relays resource reads (stdio engine chunks). */
  readResource(uri: string): Promise<string | undefined>;
}

const quiet = <T>(p: Promise<T>): Promise<T | undefined> => p.catch(() => undefined);

export function hostPortOf(app: App): HostPort {
  return {
    callTool: (name, args) => app.callServerTool({ name, arguments: args }),
    sendText: async (text) => {
      await quiet(app.sendMessage({ role: "user", content: [{ type: "text", text }] }));
    },
    updateContext: async (text) => {
      await quiet(app.updateModelContext({ content: [{ type: "text", text }] }));
    },
    requestDisplay: async (mode) => (await quiet(app.requestDisplayMode({ mode })))?.mode,
    context: () => app.getHostContext(),
    readResource: async (uri) => {
      if (!app.getHostCapabilities()?.serverResources) return undefined;
      return resourceText(await quiet(app.readServerResource({ uri })));
    },
  };
}

/** The text of the first content of a resource read, if it has one. O(1). */
export function resourceText(result: unknown): string | undefined {
  const first: unknown =
    isRecord(result) && Array.isArray(result["contents"]) ? result["contents"][0] : undefined;
  return isRecord(first) && typeof first["text"] === "string" ? first["text"] : undefined;
}

/** True when the host lists `mode` among the display modes this view may request. */
export function canDisplay(ctx: McpUiHostContext | undefined, mode: McpUiDisplayMode): boolean {
  return (ctx?.availableDisplayModes ?? []).includes(mode);
}

/** CSS custom properties for the host's safe-area insets (PiP and mobile fullscreen). */
export function insetVars(ctx: McpUiHostContext | undefined): Record<string, string> {
  const i = ctx?.safeAreaInsets ?? { top: 0, right: 0, bottom: 0, left: 0 };
  const px = (n: number): string => `${String(n)}px`;
  return {
    "--inset-top": px(i.top),
    "--inset-right": px(i.right),
    "--inset-bottom": px(i.bottom),
    "--inset-left": px(i.left),
  };
}

/** Installs the token CSS once; later theme changes only flip `data-theme` and host variables. */
export function installThemeCss(doc: Document): void {
  if (doc.getElementById("aporia-theme")) return;
  const style = doc.createElement("style");
  style.id = "aporia-theme";
  style.textContent = themeCss();
  doc.head.prepend(style);
}

/** Theme, host variables and fonts; the system scheme decides when the host names no theme. O(variables). */
function applyTheme(root: HTMLElement, ctx: McpUiHostContext | undefined): void {
  const prefersDark =
    typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
  applyDocumentTheme(themeOf(ctx, prefersDark));
  for (const [k, v] of Object.entries(hostVariables(ctx))) root.style.setProperty(k, v);
  const fonts = ctx?.styles?.css?.fonts;
  if (fonts) applyHostFonts(fonts);
}

/** Applies theme, host variables, fonts, display mode and insets to the document (the language comes from `applyLocale`). */
export function applyHostContext(doc: Document, ctx: McpUiHostContext | undefined): void {
  const root = doc.documentElement;
  applyTheme(root, ctx);
  for (const [k, v] of Object.entries(insetVars(ctx))) root.style.setProperty(k, v);
  root.dataset["display"] = ctx?.displayMode ?? "inline";
  root.dataset["platform"] = ctx?.platform ?? "web";
}

/** User or host asks for less motion. */
export const prefersReducedMotion = (): boolean =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
