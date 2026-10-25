import { button } from "../../shared/dom.js";

/** A quiet camera action; its accessible name follows the figure's locale. */
export function resetAction(): {
  readonly el: HTMLButtonElement;
  readonly set: (action: (() => void) | undefined, label: string) => void;
} {
  let current: (() => void) | undefined;
  const el = button(
    "",
    () => {
      current?.();
    },
    { class: "scene-reset" },
  );
  el.hidden = true;
  el.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 10a8 8 0 1 1 2 8M4 4v6h6"/></svg>';
  return {
    el,
    set: (action, label) => {
      current = action;
      if (!action && el.ownerDocument.activeElement === el) {
        const figure = el.closest("figure");
        if (figure) {
          figure.tabIndex = -1;
          figure.focus({ preventScroll: true });
        }
      }
      el.hidden = !action;
      el.setAttribute("aria-label", label);
      el.title = label;
    },
  };
}
