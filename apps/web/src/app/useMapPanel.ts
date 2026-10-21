import { useEffect } from "react";

import { SHEET_QUERY } from "../design-system/mediaQueries";
import { isSheetLayout, mapPanelStore, useMapPanelStore } from "../features/map/mapPanelStore";

export const MAP_TOGGLE_ID = "map-toggle";

export interface MapPanel {
  readonly open: boolean;
  readonly toggle: () => void;
  readonly close: () => void;
}

/**
 * The map rail's open state. It opens on wide screens and starts closed as a sheet on narrow ones,
 * and it follows the layout when the window crosses the sheet breakpoint.
 */
export function useMapPanel(): MapPanel {
  const open = useMapPanelStore((state) => state.open);
  const toggle = useMapPanelStore((state) => state.toggle);
  const close = useMapPanelStore((state) => state.close);
  useFollowLayout();
  useEscapeClosesSheet(open);
  return { open, toggle, close };
}

function useFollowLayout(): void {
  useEffect(() => {
    if (typeof window.matchMedia !== "function") {
      return undefined;
    }
    const media = window.matchMedia(SHEET_QUERY);
    const follow = (): void => {
      mapPanelStore.getState().setOpen(!media.matches);
    };
    media.addEventListener("change", follow);
    return () => {
      media.removeEventListener("change", follow);
    };
  }, []);
}

/** In sheet layout, Escape closes the sheet and returns focus to the button that opened it. */
function useEscapeClosesSheet(open: boolean): void {
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || !isSheetLayout()) {
        return;
      }
      mapPanelStore.getState().close();
      document.getElementById(MAP_TOGGLE_ID)?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);
}
