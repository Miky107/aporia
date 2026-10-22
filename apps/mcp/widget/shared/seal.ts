// Provenance seal (docs/UX.md §7): a small glyph plus the provenance in words. Never a color: the glyph is decorative
// (hidden from assistive tech) and the words carry the meaning.
import { sealLabel, type SealKind, type Translate } from "./i18n.js";

export const SEAL_GLYPH: Readonly<Record<SealKind, string>> = {
  person: "❝",
  "person-figure": "◆",
  measured: "◉",
  assumed: "◌",
  source: "§",
  computed: "∑",
  aporia: "✦",
  code: "⟨⟩",
};

/** `<span class="seal">` with the glyph and the translated label. O(1). */
export function sealElement(t: Translate, kind: SealKind): HTMLElement {
  const seal = document.createElement("span");
  seal.className = `seal seal-${kind}`;
  const glyph = document.createElement("span");
  glyph.className = "seal-glyph";
  glyph.setAttribute("aria-hidden", "true");
  glyph.textContent = SEAL_GLYPH[kind];
  seal.append(glyph, sealLabel(t, kind));
  return seal;
}
