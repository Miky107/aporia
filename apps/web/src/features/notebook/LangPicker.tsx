import { useId } from "react";
import type { ChangeEvent, ReactNode } from "react";

import { t } from "../../i18n/t";
import type { MessageKey } from "../../i18n/en";
import type { LangStatus } from "./useNotebook";

const KNOWN: Readonly<Record<string, MessageKey>> = {
  en: "notebook.lang.en",
  es: "notebook.lang.es",
};

/** A language's display name; a tag outside the known list is shown as written. */
function langName(lang: string): string {
  const key = KNOWN[lang];
  return key === undefined ? lang : t(key);
}

function statusText(status: LangStatus, lang: string | null, archived: boolean): string {
  if (status === "saved" && lang !== null)
    return t("notebook.lang.saved", { lang: langName(lang) });
  if (status === "failed" && !archived) return t("notebook.lang.failed");
  return "";
}

export interface LangPickerProps {
  readonly lang: string | null;
  readonly status: LangStatus;
  readonly archived: boolean;
  readonly onChange: (lang: string) => void;
}

/** The thread language: English or Spanish, plus the current tag when it is another one. Read-only when archived. */
export function LangPicker({ lang, status, archived, onChange }: LangPickerProps): ReactNode {
  const id = useId();
  const options =
    lang === null || lang in KNOWN ? Object.keys(KNOWN) : [lang, ...Object.keys(KNOWN)];
  const handle = (event: ChangeEvent<HTMLSelectElement>): void => {
    if (event.target.value !== "") onChange(event.target.value);
  };
  return (
    <div className="notebook__lang">
      <label htmlFor={id}>{t("notebook.lang.label")}</label>
      <select
        id={id}
        value={lang ?? ""}
        onChange={handle}
        disabled={archived || status === "saving"}
      >
        {lang === null ? <option value="">{t("notebook.lang.auto")}</option> : null}
        {options.map((tag) => (
          <option key={tag} value={tag}>
            {langName(tag)}
          </option>
        ))}
      </select>
      <p className="notebook__status" role="status">
        {statusText(status, lang, archived)}
      </p>
    </div>
  );
}
