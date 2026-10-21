import { useId, useState } from "react";
import type { ReactNode, SyntheticEvent } from "react";
import type { Thread } from "@aporia/core/generated";

import { APP_ROUTES, threadHref } from "../../app/routes";
import { Button } from "../../design-system";
import { t } from "../../i18n/t";

type SearchState =
  | { readonly kind: "idle" }
  | { readonly kind: "searching" }
  | { readonly kind: "failed" }
  | { readonly kind: "done"; readonly query: string; readonly threads: readonly Thread[] };

function resultText(state: SearchState): string {
  if (state.kind === "failed") return t("notebook.search.failed");
  if (state.kind !== "done") return "";
  if (state.threads.length === 0) return t("notebook.search.none", { q: state.query });
  return state.threads.length === 1
    ? t("notebook.search.one")
    : t("notebook.search.count", { n: state.threads.length });
}

function Results({ threads }: { readonly threads: readonly Thread[] }): ReactNode {
  return (
    <ul className="notebook__results">
      {threads.map((thread) => (
        <li key={thread.id}>
          <a href={threadHref(APP_ROUTES.notebook, thread.id)}>{thread.title}</a>
          {thread.state === "archived" ? (
            <span className="notebook__aside"> · {t("notebook.search.archived")}</span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export interface ThreadSearchProps {
  readonly search: (query: string) => Promise<Thread[]>;
}

/** Finds another thread by title or goal and links to its notebook. */
export function ThreadSearch({ search }: ThreadSearchProps): ReactNode {
  const id = useId();
  const [query, setQuery] = useState("");
  const [state, setState] = useState<SearchState>({ kind: "idle" });
  const submit = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const q = query.trim();
    if (q === "") return;
    setState({ kind: "searching" });
    search(q).then(
      (threads) => {
        setState({ kind: "done", query: q, threads });
      },
      () => {
        setState({ kind: "failed" });
      },
    );
  };
  return (
    <div className="notebook__search">
      <form onSubmit={submit} role="search">
        <label htmlFor={id}>{t("notebook.search.label")}</label>
        <div className="notebook__search-row">
          <input
            id={id}
            type="search"
            value={query}
            maxLength={200}
            placeholder={t("notebook.search.placeholder")}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
          <Button type="submit" disabled={state.kind === "searching"}>
            {t("notebook.search.submit")}
          </Button>
        </div>
      </form>
      <p className="notebook__status" role="status">
        {resultText(state)}
      </p>
      {state.kind === "done" && state.threads.length > 0 ? (
        <Results threads={state.threads} />
      ) : null}
    </div>
  );
}
