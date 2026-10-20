import type { Lang } from "../../i18n/lang.js";
import { asString, type Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import { linksOf, spansOf, targetOf } from "./spans.js";

const EXCERPT = 80;

const COLUMNS: Readonly<Record<Lang, Readonly<Record<"id" | "role" | "text" | "link", string>>>> = {
  en: { id: "Fragment", role: "Role", text: "Text", link: "Links to" },
  es: { id: "Fragmento", role: "Rol", text: "Texto", link: "Enlaza con" },
};

/** O(n + m) rung `table`: visible spans with their text, role and outgoing links. */
export function tableFallback(props: Props, ctx: RenderCtx): Props {
  const { text } = targetOf(props, ctx);
  const visible = spansOf(props, text).filter((s) => !s.hidden);
  const ids = new Set(visible.map((s) => s.id));
  const outgoing = new Map<string, string[]>();
  for (const link of linksOf(props)) {
    if (!ids.has(link.from) || !ids.has(link.to)) continue;
    outgoing.set(link.from, [...(outgoing.get(link.from) ?? []), link.label === "" ? link.to : `${link.to} (${link.label})`]);
  }
  const rows = visible.map((s) => ({
    id: s.id,
    role: s.role,
    text: text.slice(s.start, Math.min(s.end, s.start + EXCERPT)),
    link: (outgoing.get(s.id) ?? []).join(", "),
  }));
  return {
    type: "table",
    id: asString(props["id"], "annotated-text"),
    columns: [
      { key: "id", label: COLUMNS[ctx.lang].id },
      { key: "role", label: COLUMNS[ctx.lang].role },
      { key: "text", label: COLUMNS[ctx.lang].text },
      { key: "link", label: COLUMNS[ctx.lang].link },
    ],
    rows,
  };
}
