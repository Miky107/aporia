import type { ControlsView } from "./view/controls.js";

/** Logical paint visibility, including hidden native panels; no layout reads on pointer or motion frames. */
function painted(element: Element, root: Element): boolean {
  for (
    let current: Element | null = element;
    current && current !== root;
    current = current.parentElement
  )
    if (
      current.hasAttribute("hidden") ||
      current.hasAttribute("inert") ||
      current.getAttribute("aria-hidden") === "true" ||
      current.getAttribute("display") === "none" ||
      current.hasAttribute("disabled")
    )
      return false;
  return element.closest("defs,clipPath,mask") === null;
}
export function paintedParameters(layer: HTMLElement): ReadonlySet<string> {
  const parameters = new Set<string>();
  for (const element of Array.from(layer.querySelectorAll("[data-stage-params]"))) {
    if (!painted(element, layer)) continue;
    for (const name of (element.getAttribute("data-stage-params") ?? "").split(" "))
      if (name) parameters.add(name);
  }
  return parameters;
}
/** Observe only gesture/visibility changes, not geometry, opacity frames or the controls themselves. */
export function watchGestureAvailability(controls: ControlsView, layer: HTMLElement): () => void {
  const refresh = () => {
    controls.setActiveParameters?.(paintedParameters(layer));
  };
  const observer = new MutationObserver(refresh);
  observer.observe(layer, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-stage-params", "aria-hidden", "hidden", "inert", "display", "disabled"],
  });
  refresh();
  return () => {
    observer.disconnect();
  };
}
