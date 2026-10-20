import type { Lang } from "../../i18n/lang.js";
import type { Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import { claimsByCitation, selectCitations } from "./select.js";

const COLUMNS: Readonly<Record<Lang, Readonly<Record<"id" | "source" | "page" | "quote" | "claims", string>>>> = {
  en: { id: "Id", source: "Source", page: "Page", quote: "Quote", claims: "Claims" },
  es: { id: "Id", source: "Fuente", page: "Página", quote: "Cita", claims: "Afirmaciones" },
};

/** O(C + K) Table rung: one row per citation (id, source, page, quote, claims that rely on it). */
export function tableFallback(props: Props, ctx: RenderCtx): Props {
  const claims = claimsByCitation(ctx);
  const columns = COLUMNS[ctx.lang];
  return {
    type: "table",
    id: String(props["id"]),
    columns: [
      { key: "id", label: columns.id },
      { key: "source", label: columns.source },
      { key: "page", label: columns.page },
      { key: "quote", label: columns.quote },
      { key: "claims", label: columns.claims },
    ],
    rows: selectCitations(props, ctx).map((c) => ({
      id: c.id,
      source: c.sourceDocumentId,
      page: c.page ?? "",
      quote: c.quote,
      claims: (claims.get(c.id) ?? []).join(", "),
    })),
  };
}
