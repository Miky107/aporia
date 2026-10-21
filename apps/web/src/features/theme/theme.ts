import { create } from "zustand";

import { matchesQuery, REDUCED_MOTION_QUERY } from "../../design-system/mediaQueries";

/** "system" follows prefers-color-scheme; the other two pin the scheme through `[data-theme]` on the root. */
export type ThemeChoice = "system" | "light" | "dark";

export const THEME_CHOICES: readonly ThemeChoice[] = ["system", "light", "dark"];

export const THEME_STORAGE_KEY = "aporia.theme";

interface ThemeStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === "system" || value === "light" || value === "dark";
}

/** The saved choice, or "system" when nothing valid is saved or storage is unavailable. */
export function readTheme(storage: ThemeStorage | undefined = safeStorage()): ThemeChoice {
  try {
    const saved = storage?.getItem(THEME_STORAGE_KEY);
    return isThemeChoice(saved) ? saved : "system";
  } catch {
    return "system";
  }
}

/** Pins or releases the scheme. The tokens resolve every colour with light-dark(), so nothing else changes. */
export function applyTheme(
  choice: ThemeChoice,
  root: HTMLElement = document.documentElement,
): void {
  if (choice === "system") {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = choice;
  }
}

function saveTheme(choice: ThemeChoice, storage: ThemeStorage | undefined): void {
  try {
    if (choice === "system") {
      storage?.removeItem(THEME_STORAGE_KEY);
    } else {
      storage?.setItem(THEME_STORAGE_KEY, choice);
    }
  } catch {
    // Private mode or a full quota: the choice still applies for this visit.
  }
}

function safeStorage(): ThemeStorage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

interface ThemeState {
  readonly choice: ThemeChoice;
  readonly setChoice: (choice: ThemeChoice) => void;
}

/** One store, so every toggle on the page shows the same choice. */
export const useTheme = create<ThemeState>((set) => ({
  choice: readTheme(),
  setChoice: (choice) => {
    crossFade(() => {
      applyTheme(choice);
    });
    saveTheme(choice, safeStorage());
    set({ choice });
  },
}));

/** Cross-fades the whole page through a view transition where the browser has one and motion is welcome. */
function crossFade(change: () => void): void {
  if (typeof document.startViewTransition !== "function" || matchesQuery(REDUCED_MOTION_QUERY)) {
    change();
    return;
  }
  document.startViewTransition(change);
}
