import { messagesOf } from "../../i18n/messages.js";
import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { CitationSpec } from "../../spec-extensions.js";
import { charsFitting, ellipsize, wrapLines } from "../shared/ellipsis.js";
import { monoText, uiText } from "../shared/text.js";
import { color, GRID_LINE, SURFACE } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { claimsByCitation, selectCitations } from "./select.js";

const PAD = 6;
const GAP = 8;
const MIN_CARD_W = 150;
const MIN_CARD_H = 64;
const MAX_CARD_H = 96;
const FOOTER = 14;
const QUOTE_CHAR = 6;
const HEAD_CHAR = 6.2;
const LINE = 13;

export interface CardLayout {
  readonly cols: number;
  readonly cardW: number;
  readonly cardH: number;
  readonly visible: number;
}

/** O(1) Grid of cards inside the region: as many columns as fit, as many rows as fit (a footer announces the rest). */
export function layoutCards(count: number, width: number, height: number): CardLayout {
  const cols = Math.max(Math.min(Math.floor((width + GAP) / (MIN_CARD_W + GAP)), count), 1);
  const cardW = Math.max((width - GAP * (cols - 1)) / cols, 8);
  const rowsNeeded = Math.ceil(count / cols);
  const fitRows = Math.max(Math.floor((height + GAP) / (MIN_CARD_H + GAP)), 1);
  const rows = Math.max(Math.min(rowsNeeded, fitRows), 1);
  const overflow = rowsNeeded > rows;
  const usable = height - (overflow ? FOOTER : 0);
  const cardH = Math.max(Math.min((usable - GAP * (rows - 1)) / rows, MAX_CARD_H), 8);
  return { cols, cardW, cardH, visible: Math.min(rows * cols, count) };
}

const sourceLine = (c: CitationSpec): string =>
  `${c.id} · ${c.sourceDocumentId}${c.page === undefined ? "" : ` · p. ${String(c.page)}`}`;

function card(
  c: CitationSpec,
  at: { x: number; y: number },
  layout: CardLayout,
  footer: string,
): VNode {
  const { x, y } = at;
  const { cardW, cardH } = layout;
  const headChars = charsFitting(cardW - 2 * PAD, HEAD_CHAR);
  const quoteLines = Math.max(Math.floor((cardH - 30) / LINE), 1);
  const quote = wrapLines(`«${c.quote}»`, charsFitting(cardW - 2 * PAD, QUOTE_CHAR), quoteLines);
  const body = quote.map((line, i) =>
    uiText({ x: x + PAD, y: y + 29 + i * LINE, "font-size": 11 }, line),
  );
  const used = 29 + quote.length * LINE;
  const foot =
    footer !== "" && used + LINE <= cardH
      ? [monoText({ x: x + PAD, y: y + used + 2, "font-size": 9 }, ellipsize(footer, headChars))]
      : [];
  return h("g", { "data-key": `cite:${c.id}` }, [
    h("rect", {
      x,
      y,
      width: cardW,
      height: cardH,
      rx: 4,
      fill: SURFACE,
      stroke: GRID_LINE,
      "stroke-width": 1.25,
    }),
    h("rect", { x, y, width: 3, height: cardH, fill: color("accent") }),
    monoText(
      { x: x + PAD + 2, y: y + 15, "font-size": 10, "font-weight": 600, fill: color("ink") },
      ellipsize(sourceLine(c), headChars),
    ),
    ...body,
    ...foot,
  ]);
}

const claimsFooter = (claims: readonly string[], ctx: RenderCtx): string =>
  claims.length === 0 ? "" : `${messagesOf(ctx.lang).claimsLabel}: ${claims.join(", ")}`;

/** O(C + K) Strip of quote cards (source id, page, truncated quote) for the citations of `ctx.ext`. */
export function renderCitationStrip(props: Props, ctx: RenderCtx): VNode[] {
  const chosen = selectCitations(props, ctx);
  const layout = layoutCards(chosen.length, ctx.width, ctx.height);
  const claims = claimsByCitation(ctx);
  const cards = chosen.slice(0, layout.visible).map((c, i) =>
    card(
      c,
      {
        x: (i % layout.cols) * (layout.cardW + GAP),
        y: Math.floor(i / layout.cols) * (layout.cardH + GAP),
      },
      layout,
      claimsFooter(claims.get(c.id) ?? [], ctx),
    ),
  );
  const hidden = chosen.length - layout.visible;
  const footer =
    hidden > 0
      ? [monoText({ x: 0, y: ctx.height - 3 }, messagesOf(ctx.lang).extraSources(hidden))]
      : [];
  const id = asString(props["id"], "");
  return [
    h("g", { "data-key": id, "data-primitive": "citation-strip", "data-id": id }, [
      ...cards,
      ...footer,
    ]),
  ];
}
