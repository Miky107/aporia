// Host look inside the figure: the host's style variables feed the `--scene-*` tokens scene-runtime paints with, while
// Aporia keeps its own identity for meaning (verdigris = active, coral = tension only). Never the host's success/danger.
import type {
  McpUiHostContext,
  McpUiStyleVariableKey,
  McpUiTheme,
} from "@modelcontextprotocol/ext-apps";

export type SceneToken =
  | "--scene-surface"
  | "--scene-surface-2"
  | "--scene-ink"
  | "--scene-text-muted"
  | "--scene-muted"
  | "--scene-line"
  | "--scene-font"
  | "--scene-font-mono"
  | "--scene-radius"
  | "--scene-radius-sm"
  | "--scene-border-width"
  | "--scene-text-size"
  | "--scene-text-sm"
  | "--scene-weight-strong"
  | "--scene-shadow-sm"
  | "--scene-surface-3"
  | "--scene-line-strong"
  | "--scene-accent"
  | "--scene-accent-text"
  | "--scene-accent-soft"
  | "--scene-tension"
  | "--scene-tension-soft"
  | "--scene-shadow";

/** Which host variable a scene token follows. Tokens absent here are Aporia's own and never follow the host. */
export const HOST_TOKEN_MAP: Readonly<Partial<Record<SceneToken, McpUiStyleVariableKey>>> = {
  "--scene-surface": "--color-background-primary",
  "--scene-surface-2": "--color-background-secondary",
  "--scene-ink": "--color-text-primary",
  "--scene-text-muted": "--color-text-secondary",
  "--scene-muted": "--color-text-tertiary",
  "--scene-line": "--color-border-primary",
  "--scene-font": "--font-sans",
  "--scene-font-mono": "--font-mono",
  "--scene-radius": "--border-radius-lg",
  "--scene-radius-sm": "--border-radius-md",
  "--scene-border-width": "--border-width-regular",
  "--scene-text-size": "--font-text-md-size",
  "--scene-text-sm": "--font-text-sm-size",
  "--scene-weight-strong": "--font-weight-semibold",
  "--scene-shadow-sm": "--shadow-sm",
  "--scene-surface-3": "--color-background-tertiary",
  "--scene-line-strong": "--color-border-secondary",
};

type Palette = Readonly<Record<SceneToken, string>>;

const SHARED = {
  "--scene-font": "Manrope, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
  "--scene-font-mono": "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  "--scene-radius": "12px",
  "--scene-radius-sm": "8px",
  "--scene-border-width": "1px",
  "--scene-text-size": "15px",
  "--scene-text-sm": "13px",
  "--scene-weight-strong": "600",
} as const;

/** Fallbacks when the host sends no variables. */
export const FALLBACK: Readonly<Record<McpUiTheme, Palette>> = {
  light: {
    ...SHARED,
    "--scene-surface": "#ffffff",
    "--scene-surface-2": "#f6f8fa",
    "--scene-ink": "#141a21",
    "--scene-text-muted": "#5b6670",
    "--scene-muted": "#98a3ad",
    "--scene-line": "#dde3e8",
    "--scene-accent": "#0f8b7a",
    // The drawn verdigris is 4.2:1 on white; text and the primary button need 4.5:1, so they use this darker one.
    "--scene-accent-text": "#0b7466",
    "--scene-accent-soft": "#d8f0ec",
    "--scene-tension": "#d85a3a",
    "--scene-tension-soft": "#fbe7e0",
    "--scene-shadow": "rgba(20, 26, 33, 0.08)",
    "--scene-shadow-sm": "0 1px 2px rgba(20, 26, 33, 0.12)",
    "--scene-surface-3": "#eef1f4",
    "--scene-line-strong": "#c4cdd6",
  },
  dark: {
    ...SHARED,
    "--scene-surface": "#1b1f24",
    "--scene-surface-2": "#22272e",
    "--scene-ink": "#e8ecef",
    "--scene-text-muted": "#a9b3bc",
    "--scene-muted": "#6b7680",
    "--scene-line": "#343b43",
    "--scene-accent": "#3cc2ae",
    "--scene-accent-text": "#3cc2ae",
    "--scene-accent-soft": "#1f3d39",
    "--scene-tension": "#f07a5a",
    "--scene-tension-soft": "#4a2a22",
    "--scene-shadow": "rgba(0, 0, 0, 0.35)",
    "--scene-shadow-sm": "0 1px 2px rgba(0, 0, 0, 0.4)",
    "--scene-surface-3": "#2a3038",
    "--scene-line-strong": "#4a525c",
  },
};

/** One declaration: the host variable when it is set, else the fallback for the theme. */
export function tokenValue(token: SceneToken, theme: McpUiTheme): string {
  const host = HOST_TOKEN_MAP[token];
  const fallback = FALLBACK[theme][token];
  return host ? `var(${host}, ${fallback})` : fallback;
}

/** The CSS that defines every scene token for both themes, keyed on `data-theme` (set by applyDocumentTheme). */
export function themeCss(): string {
  const block = (theme: McpUiTheme): string =>
    (Object.keys(FALLBACK[theme]) as SceneToken[])
      .map((t) => `${t}: ${tokenValue(t, theme)};`)
      .join(" ");
  return [
    `:root { color-scheme: light; ${block("light")} }`,
    `:root[data-theme="dark"] { color-scheme: dark; ${block("dark")} }`,
    `@media (prefers-color-scheme: dark) { :root:not([data-theme]) { color-scheme: dark; ${block("dark")} } }`,
  ].join("\n");
}

/** Theme from the host context, else the OS preference. */
export function themeOf(ctx: McpUiHostContext | undefined, prefersDark: boolean): McpUiTheme {
  return ctx?.theme ?? (prefersDark ? "dark" : "light");
}

/** Host variables worth applying: only those a scene token follows, and only defined ones. */
export function hostVariables(ctx: McpUiHostContext | undefined): Record<string, string> {
  const vars = ctx?.styles?.variables ?? {};
  const wanted = new Set<string>(Object.values(HOST_TOKEN_MAP));
  return Object.fromEntries(
    Object.entries(vars).filter(
      (e): e is [string, string] => wanted.has(e[0]) && typeof e[1] === "string",
    ),
  );
}

/** The theme as resolved in `doc` now (host variables applied), for documents that cannot read ours (sandboxes). O(tokens). */
export function themeSnapshot(doc: Document): { mode: McpUiTheme; tokens: Record<string, string> } {
  const root = doc.documentElement;
  const view = doc.defaultView;
  const style = view ? view.getComputedStyle(root) : undefined;
  const mode: McpUiTheme = root.dataset["theme"] === "dark" ? "dark" : "light";
  const tokens = (Object.keys(FALLBACK[mode]) as SceneToken[]).map((t) => [
    t,
    style?.getPropertyValue(t).trim() || FALLBACK[mode][t],
  ]);
  return { mode, tokens: Object.fromEntries(tokens) as Record<string, string> };
}
