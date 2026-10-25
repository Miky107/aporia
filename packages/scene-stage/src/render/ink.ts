import type { StageTheme } from "../types.js";
export function roleInk(role: string, theme: StageTheme): string {
  const known: Readonly<Record<string, string>> = {
    ink: theme.ink,
    muted: theme.muted,
    accent: theme.accent,
    tension: theme.tension,
    background: theme.background,
    ...theme.roles,
  };
  return /^#[a-f\d]{6}([a-f\d]{2})?$/i.test(role) ? role : (known[role] ?? theme.ink);
}
