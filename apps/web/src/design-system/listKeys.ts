export type ListOrientation = "vertical" | "horizontal";

const FORWARD: Readonly<Record<ListOrientation, string>> = {
  vertical: "ArrowDown",
  horizontal: "ArrowRight",
};
const BACKWARD: Readonly<Record<ListOrientation, string>> = {
  vertical: "ArrowUp",
  horizontal: "ArrowLeft",
};

/**
 * The index a list key moves focus to. Arrows along the list's orientation wrap around; Home and End jump to the ends.
 * Returns null when the key is not a list key or there is nothing to move through.
 */
export function nextIndex(
  current: number,
  count: number,
  key: string,
  orientation: ListOrientation = "vertical",
): number | null {
  if (count === 0) {
    return null;
  }
  switch (key) {
    case FORWARD[orientation]:
      return current + 1 >= count ? 0 : current + 1;
    case BACKWARD[orientation]:
      return current <= 0 ? count - 1 : current - 1;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}
