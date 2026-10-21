import { useId } from "react";
import type { ReactNode } from "react";

import type { MessageKey } from "../../i18n/en";
import { t } from "../../i18n/t";
import { THEME_CHOICES, useTheme } from "./theme";
import type { ThemeChoice } from "./theme";
import "./theme.css";

const LABELS: Readonly<Record<ThemeChoice, MessageKey>> = {
  system: "account.theme.system",
  light: "account.theme.light",
  dark: "account.theme.dark",
};

const ICON = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
  focusable: false,
} as const;

function ThemeIcon({ choice }: { readonly choice: ThemeChoice }): ReactNode {
  if (choice === "light") {
    return (
      <svg {...ICON}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
      </svg>
    );
  }
  if (choice === "dark") {
    return (
      <svg {...ICON}>
        <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
      </svg>
    );
  }
  return (
    <svg {...ICON}>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  );
}

export interface ThemeToggleProps {
  /** Compact keeps the icons and hides the words, for the account menu. */
  readonly compact?: boolean;
}

/** System, light or dark as one radio group. The choice is saved on this device and applied at once. */
export function ThemeToggle({ compact = false }: ThemeToggleProps): ReactNode {
  const name = useId();
  const choice = useTheme((state) => state.choice);
  const setChoice = useTheme((state) => state.setChoice);
  return (
    <fieldset className="theme-toggle" data-compact={compact ? "true" : undefined}>
      <legend className="theme-toggle__legend">{t("account.theme.label")}</legend>
      {THEME_CHOICES.map((option) => (
        <label key={option} className="theme-toggle__option" title={t(LABELS[option])}>
          <input
            type="radio"
            name={name}
            value={option}
            checked={choice === option}
            onChange={() => {
              setChoice(option);
            }}
          />
          <ThemeIcon choice={option} />
          <span className="theme-toggle__text">{t(LABELS[option])}</span>
        </label>
      ))}
    </fieldset>
  );
}
