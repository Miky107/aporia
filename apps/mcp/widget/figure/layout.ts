// The figure widget's views for one Text, in reading order (docs/UX.md §3): the figure with its caption right under it,
// the notices, the object's own controls, the live region and the error line. Nothing else: no header, no
// question, no buttons that speak in the chat. Views are rebuilt only when the person's language changes; the shell
// (shell.ts) owns every state change.
import type { Text } from "../shared/i18n.js";
import { el } from "../shared/dom.js";
import { captionView, type CaptionView } from "./view/caption.js";
import { liveView, type LiveView } from "./view/live.js";
import { noticesView, type NoticesView } from "./view/notices.js";
import { stageView, type StageView } from "./view/stage.js";

export interface LayoutHandlers {
  readonly onTap: (id: string, label: string, node: Element) => void;
  readonly onResize: (width: number) => void;
}

export interface Layout {
  readonly root: HTMLElement;
  readonly stage: StageView;
  readonly caption: CaptionView;
  readonly notices: NoticesView;
  readonly controlsSlot: HTMLElement;
  readonly live: LiveView;
  readonly error: HTMLElement;
}

/** The hidden alert paragraph shown when the figure cannot render. */
function errorBanner(text: Text): HTMLElement {
  const error = el("p", {
    class: "fig-error",
    attrs: { role: "alert" },
    text: text.t("widget.error"),
  });
  error.hidden = true;
  return error;
}

export function buildLayout(text: Text, h: LayoutHandlers): Layout {
  const stage = stageView({ onTap: h.onTap, onResize: h.onResize });
  const caption = captionView(text);
  const notices = noticesView(text);
  const controlsSlot = el("div", { class: "controls-slot" });
  const live = liveView();
  const error = errorBanner(text);
  stage.el.append(el("figcaption", { class: "fig-foot" }, [caption.el]));
  const main = el("main", { class: "fig-main" }, [
    stage.el,
    error,
    notices.el,
    controlsSlot,
    live.el,
  ]);
  const root = el("div", { class: "fig-app" }, [main]);
  return { root, stage, caption, notices, controlsSlot, live, error };
}
