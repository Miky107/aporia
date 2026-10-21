import { useId, useState } from "react";
import type { SyntheticEvent, ReactNode } from "react";

import { Button, TextField } from "../../design-system";
import { t } from "../../i18n/t";
import type { MaterialHit } from "./api/types";
import type { LibraryApi } from "./libraryApi";

export interface MaterialSearchProps {
  readonly search: LibraryApi["search"];
}

type SearchState =
  | { readonly kind: "idle" }
  | { readonly kind: "busy"; readonly query: string }
  | { readonly kind: "done"; readonly query: string; readonly hits: readonly MaterialHit[] }
  | { readonly kind: "error"; readonly query: string };

/** Where a passage comes from: material, section path and page, as far as each is known. */
function provenance(hit: MaterialHit): string {
  const parts = [hit.title, ...(hit.sectionPath.length > 0 ? [hit.sectionPath.join(" › ")] : [])];
  if (hit.page !== null) {
    parts.push(t("materials.search.page", { n: hit.page }));
  }
  return parts.join(" · ");
}

function Results({ state }: { readonly state: SearchState }): ReactNode {
  if (state.kind === "idle") {
    return <p className="library__lead">{t("materials.search.lead")}</p>;
  }
  if (state.kind === "busy") {
    return <p className="library__lead">{t("materials.search.busy")}</p>;
  }
  if (state.kind === "error") {
    return (
      <p className="library__note" data-tone="error">
        {t("materials.search.error")}
      </p>
    );
  }
  if (state.hits.length === 0) {
    return <p className="library__note">{t("materials.search.none", { q: state.query })}</p>;
  }
  return (
    <>
      <p className="library__count">
        {t("materials.search.results", { n: state.hits.length, q: state.query })}
      </p>
      <ol className="hits">
        {state.hits.map((hit) => (
          <li key={hit.chunkId} className="hit">
            <p className="hit__source">{provenance(hit)}</p>
            <blockquote className="hit__text">{hit.content}</blockquote>
          </li>
        ))}
      </ol>
    </>
  );
}

/** Search over the passages of ready materials; every result says where it comes from. */
export function MaterialSearch({ search }: MaterialSearchProps): ReactNode {
  const id = useId();
  const [query, setQuery] = useState("");
  const [state, setState] = useState<SearchState>({ kind: "idle" });
  const onSubmit = (event: SyntheticEvent): void => {
    event.preventDefault();
    const q = query.trim();
    if (q === "" || state.kind === "busy") {
      return;
    }
    setState({ kind: "busy", query: q });
    search(q)
      .then((hits) => {
        setState({ kind: "done", query: q, hits });
      })
      .catch(() => {
        setState({ kind: "error", query: q });
      });
  };
  return (
    <section className="page-section library__search" aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>{t("materials.search.heading")}</h2>
      <form className="search" role="search" onSubmit={onSubmit}>
        <TextField
          id={`${id}-q`}
          label={t("materials.search.label")}
          hideLabel={false}
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
        />
        <Button type="submit" variant="primary" disabled={state.kind === "busy"}>
          {t("materials.search.submit")}
        </Button>
      </form>
      <div aria-live="polite" aria-atomic="false">
        <Results state={state} />
      </div>
    </section>
  );
}
