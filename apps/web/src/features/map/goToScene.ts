import { matchesQuery, REDUCED_MOTION_QUERY } from "../../design-system/mediaQueries";
import { focusMoment } from "../moments/momentActions";
import { findSceneCard, SHOW_FIGURE_EVENT } from "../scenes/sceneAnchor";
import { isSheetLayout, mapPanelStore } from "./mapPanelStore";

export const FLASH_CLASS = "scene--flash";
export const FLASH_MS = 1300;

/**
 * Brings a figure's card into view from the map or a link: scrolls (instantly when motion is reduced), asks the card to
 * show that figure, flashes it, moves focus into it, records the look, and closes the sheet on narrow screens.
 */
export function goToScene(momentId: string): void {
  const element = findSceneCard(momentId);
  if (element === null) {
    return;
  }
  element.dispatchEvent(new CustomEvent<string>(SHOW_FIGURE_EVENT, { detail: momentId }));
  element.scrollIntoView({
    behavior: matchesQuery(REDUCED_MOTION_QUERY) ? "auto" : "smooth",
    block: "start",
  });
  flash(element);
  element.focus({ preventScroll: true });
  focusMoment(momentId);
  if (isSheetLayout()) {
    mapPanelStore.getState().close();
  }
}

function flash(element: HTMLElement): void {
  element.classList.remove(FLASH_CLASS);
  element.getBoundingClientRect();
  element.classList.add(FLASH_CLASS);
  window.setTimeout(() => {
    element.classList.remove(FLASH_CLASS);
  }, FLASH_MS);
}
