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
      el.hidden = !action;
      el.setAttribute("aria-label", label);
      el.title = label;
    },
  };
}
