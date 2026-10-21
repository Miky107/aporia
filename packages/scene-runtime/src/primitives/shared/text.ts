import { FONTS } from "../../catalog/index.js";
import { h, type AttrInput, type VNode } from "../../vdom/index.js";
import { TEXT_INK, TEXT_MUTED } from "./tones.js";

/** Monospace figure text (numbers, readouts, ticks). */
export const monoText = (attrs: AttrInput, content: string): VNode =>
  h("text", { "font-family": FONTS.mono, "font-size": 10.5, fill: TEXT_MUTED, ...attrs }, [
    content,
  ]);

/** UI-font label text. */
export const uiText = (attrs: AttrInput, content: string): VNode =>
  h("text", { "font-family": FONTS.ui, "font-size": 12, fill: TEXT_INK, ...attrs }, [content]);
