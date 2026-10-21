/** The DOM id of a card, named after its first figure; the map and links scroll to it. */
export function sceneAnchorId(momentId: string): string {
  return `scene-${momentId}`;
}

/** Event a card listens for to show one of its figures; the detail is the figure's moment id. */
export const SHOW_FIGURE_EVENT = "aporia:show-figure";

/** The card that holds a figure, whether it is the card's first figure or a later one. */
export function findSceneCard(momentId: string): HTMLElement | null {
  const byId = document.getElementById(sceneAnchorId(momentId));
  if (byId !== null) {
    return byId;
  }
  const cards = document.querySelectorAll<HTMLElement>("[data-moments]");
  return (
    [...cards].find((card) => card.dataset.moments?.split(" ").includes(momentId) ?? false) ?? null
  );
}
