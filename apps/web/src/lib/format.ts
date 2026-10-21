import { UI_LOCALE } from "../i18n/t";

const DATE = new Intl.DateTimeFormat(UI_LOCALE, { dateStyle: "medium" });
const DATE_TIME = new Intl.DateTimeFormat(UI_LOCALE, { dateStyle: "medium", timeStyle: "short" });

/** A calendar date in the interface language; an unreadable value is returned as given. */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : DATE.format(date);
}

/** A date and time in the interface language; an unreadable value is returned as given. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : DATE_TIME.format(date);
}

/** A size in bytes as KB or MB, one decimal at most. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${String(Math.max(1, Math.round(bytes / 1024)))} KB`;
  }
  return `${String(Math.round((bytes / (1024 * 1024)) * 10) / 10)} MB`;
}
