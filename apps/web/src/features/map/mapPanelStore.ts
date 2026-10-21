import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import { createStore } from "zustand/vanilla";

import { matchesQuery, SHEET_QUERY } from "../../design-system/mediaQueries";

export interface MapPanelState {
  /** Whether the comprehension map is shown (a bottom sheet in the narrow layout). */
  readonly open: boolean;
  readonly toggle: () => void;
  readonly close: () => void;
  readonly setOpen: (open: boolean) => void;
}

/** True in the narrow layout, where the map is a sheet over the thread. */
export function isSheetLayout(): boolean {
  return matchesQuery(SHEET_QUERY);
}

export function createMapPanelStore(initialOpen: boolean): StoreApi<MapPanelState> {
  return createStore<MapPanelState>()((set) => ({
    open: initialOpen,
    toggle: () => {
      set((state) => ({ open: !state.open }));
    },
    close: () => {
      set({ open: false });
    },
    setOpen: (open) => {
      set({ open });
    },
  }));
}

/** The map starts open on the wide layout and closed as a sheet on the narrow one. */
export const mapPanelStore: StoreApi<MapPanelState> = createMapPanelStore(!isSheetLayout());

export function useMapPanelStore<T>(selector: (state: MapPanelState) => T): T {
  return useStore(mapPanelStore, selector);
}
