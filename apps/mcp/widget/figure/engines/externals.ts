// Regions of the figure another engine fills (scene-runtime `ExternalSlot`): a positioned layer per slot over the SVG,
// placed by its box in viewBox units, so it follows the figure at any width. space3d loads its engine on demand;
// sandbox runs the figure's code in a nested sandboxed iframe. A failure degrades the slot and is reported, never thrown.
import type { Space3dOptions } from "@aporia/scene-3d";
import type { CameraCue } from "@aporia/scene-3d";
import type { FigureViewState, CameraPose } from "../../../src/shared/types.js";
import type { ExternalSlot } from "@aporia/scene-runtime";

import type { Localization } from "../../../src/shared/types.js";
import type { Translate } from "../../shared/i18n.js";
import type { AssetSource } from "./chunks.js";

import type { ReadoutValue, SandboxInit } from "./sandbox/protocol.js";

/** A sandbox readout as declared by the primitive (`readouts: [{key, label, unit}]`). */
export interface SandboxReadoutDecl {
  readonly key: string;
  readonly label: string;
  readonly unit?: string;
}

export interface ExternalsOptions {
  readonly onViewAvailability?: () => void;
  readonly project?: string;
  /** Absolutely positioned layer over the SVG, the same size as the figure. */
  readonly layer: HTMLElement;
  readonly spec?: unknown;
  readonly presentation?: string;
  readonly cameras?: Readonly<Record<string, CameraCue>>;
  readonly view?: FigureViewState;
  readonly onView?: (slot: string, pose: CameraPose) => void;
  readonly assets: AssetSource;
  readonly localization: Localization;
  readonly t: Translate;
  readonly reducedMotion: boolean;
  readonly revealed: boolean;
  readonly theme: () => SandboxInit["theme"];
  readonly onHeight?: (height: number) => void;
  readonly onReadout: (decl: SandboxReadoutDecl, value: ReadoutValue) => void;
  readonly drags?: Space3dOptions["drags"];
  readonly onParamInput?: Space3dOptions["onParamInput"];
  readonly onParamSettle?: Space3dOptions["onParamSettle"];
  readonly onSelect: (id: string) => void;
  /** A slot fell to a simpler rung; `reason` is already in the person's language. */
  readonly onDegrade: (reason: string) => void;
}

/** The mounted slots of one figure. */
export interface Externals {
  readonly hasSpatial?: boolean;
  prepareHandoff?(prior: Externals): { commit(): void; activate(): void };
  readonly ready?: Promise<void>;
  present(
    id: string | undefined,
    cameras: Readonly<Record<string, CameraCue>>,
    animate: boolean,
  ): void;
  preparePresentation?(
    id: string | undefined,
    cameras: Readonly<Record<string, CameraCue>>,
    animate: boolean,
  ): () => void;
  highlight(ids: readonly string[]): void;
  restore(view: FigureViewState): void;
  readonly reset: () => void;
  /** New scopes after a param change; slots are matched by id. O(slots). */
  update(slots: readonly ExternalSlot[], source?: "reader", names?: readonly string[]): void;
  reveal(): void;
  /** Re-places the slots for a figure laid out at `width` × `height`. O(slots). */
  layout(slots: readonly ExternalSlot[], width: number, height: number): void;
  retheme(): void;
  focus(ids: readonly string[]): void;
  dispose(): void;
}

import { StageSlot } from "./stage.js";
import { mountSpatial, mountProgram, sandboxReadouts } from "./external-slots.js";
import type { Mounted } from "./external-types.js";
export { sandboxReadouts };
const pct = (part: number, whole: number): string =>
  `${String(whole > 0 ? (part / whole) * 100 : 0)}%`;

/** Places `el` over the slot's box, in percent of the figure so it scales with the SVG. O(1). */
export function placeSlot(
  el: HTMLElement,
  slot: ExternalSlot,
  width: number,
  height: number,
): void {
  el.style.left = pct(slot.box.x, width);
  el.style.top = pct(slot.box.y, height);
  el.style.width = pct(slot.box.width, width);
  el.style.height = pct(slot.box.height, height);
}

function disposeEntries(entries: readonly { mounted: Mounted; el: HTMLElement }[]): void {
  for (const entry of entries) {
    entry.mounted.dispose();
    entry.el.remove();
  }
}

/** Mounts every slot of a figure laid out at `width` × `height`. O(slots) plus each engine's first paint. */
export function mountExternals(
  slots: readonly ExternalSlot[],
  width: number,
  height: number,
  o: ExternalsOptions,
): Externals {
  const doc = o.layer.ownerDocument;
  const entries = slots.map((slot) => {
    const el = doc.createElement("div");
    el.className = `external external-${slot.type}`;
    el.dataset["external"] = slot.id;
    placeSlot(el, slot, width, height);
    o.layer.append(el);
    return {
      slot,
      el,
      mounted:
        slot.type === "stage"
          ? new StageSlot(el, slot, o)
          : (slot.type === "space3d" ? mountSpatial : mountProgram)(el, slot, o),
    };
  });
  const stopVisibility = watchVisibility(entries, doc);
  return externalHandle(entries, o.presentation, stopVisibility);
}

interface Entry {
  slot: ExternalSlot;
  el: HTMLElement;
  mounted: Mounted;
}
const mountedEntries = new WeakMap<Externals, readonly Entry[]>();
function externalHandle(
  entries: Entry[],
  initial: string | undefined,
  stopVisibility: () => void,
): Externals {
  const each = (fn: (m: Mounted) => void): void => {
    eachMounted(entries, fn);
  };
  const preparePresentation = presentationCoordinator(entries, initial);
  const handle: Externals = {
    get hasSpatial() {
      return entries.some((e) => e.mounted.hasSpatial === true);
    },
    ready: preparedEntries(entries),
    prepareHandoff: (prior) => handoffEntries(entries, mountedEntries.get(prior) ?? []),
    preparePresentation,
    present: (id, cameras, animate) => {
      preparePresentation(id, cameras, animate)();
    },
    highlight: (ids) => {
      each((m) => m.highlight?.(ids));
    },
    restore: (view) => {
      restoreEntries(entries, view);
    },
    reset: () => {
      resetEntries(entries);
    },
    update: (next, source, names) => {
      for (const e of entries) {
        const s = next.find((n) => n.id === e.slot.id);
        if (s) updateEntry(e.mounted, s.scope, source, names);
      }
    },
    reveal: () => {
      each((m) => {
        m.reveal();
      });
    },
    layout: (next, w, h) => {
      layoutEntries(entries, next, w, h);
    },
    retheme: () => {
      each((m) => {
        m.retheme();
      });
    },
    focus: (ids) => {
      each((m) => {
        m.focus(ids);
      });
    },
    dispose: () => {
      stopVisibility();
      disposeEntries(entries);
    },
  };
  mountedEntries.set(handle, entries);
  return handle;
}
function updateEntry(
  mounted: Mounted,
  scope: ExternalSlot["scope"],
  source?: "reader",
  names?: readonly string[],
): void {
  if (source === "reader" && mounted.input) mounted.input(scope, names);
  else mounted.update(scope);
}
function handoffEntries(entries: readonly Entry[], prior: readonly Entry[]) {
  const prepared = entries.flatMap((entry) => {
    const old = prior.find((p) => p.slot.id === entry.slot.id && p.slot.type === entry.slot.type),
      handoff = old ? entry.mounted.prepareHandoff?.(old.mounted) : undefined;
    return handoff ? [handoff] : [];
  });
  return {
    commit: () => {
      prepared.forEach((p) => {
        p.commit();
      });
    },
    activate: () => {
      prepared.forEach((p) => {
        p.activate();
      });
    },
  };
}

function layoutEntries(
  entries: Entry[],
  slots: readonly ExternalSlot[],
  width: number,
  height: number,
): void {
  for (const e of entries) {
    placeSlot(e.el, slots.find((n) => n.id === e.slot.id) ?? e.slot, width, height);
    e.mounted.resize(e.el.clientWidth || e.slot.box.width, e.el.clientHeight || e.slot.box.height);
  }
}

function resetEntries(entries: Entry[]): void {
  entries.forEach((e) => {
    e.mounted.reset?.();
  });
}

function restoreEntries(entries: Entry[], view: FigureViewState): void {
  entries.forEach((e) => {
    e.mounted.select?.(view.selection ?? []);
    e.mounted.restore?.(view);
    const cue = view.cameras?.[e.slot.id];
    if (cue) e.mounted.frame?.(cue, false);
  });
}

function watchVisibility(entries: Entry[], doc: Document): () => void {
  const visible = new Map(entries.map((e) => [e.el, true]));
  const apply = () => {
    entries.forEach((e) => {
      e.mounted.visibility?.(doc.visibilityState !== "hidden" && visible.get(e.el) !== false);
    });
  };
  const observer =
    typeof IntersectionObserver === "function"
      ? new IntersectionObserver((changes) => {
          changes.forEach((change) => {
            visible.set(change.target as HTMLElement, change.isIntersecting);
          });
          apply();
        })
      : undefined;
  entries.forEach((e) => {
    observer?.observe(e.el);
  });
  doc.addEventListener("visibilitychange", apply);
  apply();
  return () => {
    observer?.disconnect();
    doc.removeEventListener("visibilitychange", apply);
  };
}

function eachMounted(entries: readonly Entry[], fn: (m: Mounted) => void): void {
  entries.forEach((e) => {
    fn(e.mounted);
  });
}
function preparedEntries(entries: readonly Entry[]): Promise<void> {
  return Promise.all(entries.flatMap((e) => (e.mounted.prepared ? [e.mounted.prepared] : []))).then(
    () => {},
  );
}

function prepareEntry(
  entry: Entry,
  id: string | undefined,
  cue: CameraCue | undefined,
  animate: boolean,
): () => void {
  const ready = entry.mounted.preparePresentation?.(id, animate);
  return () => {
    if (ready) ready();
    else entry.mounted.present?.(id, animate);
    if (cue) entry.mounted.frame?.(cue, animate);
  };
}

function presentationCoordinator(entries: Entry[], initial: string | undefined) {
  let current = initial;
  return (
    id: string | undefined,
    cameras: Readonly<Record<string, CameraCue>>,
    animate: boolean,
  ): (() => void) => {
    if (id === current) return () => {};
    const commits = entries.map((e) => prepareEntry(e, id, cameras[e.slot.id], animate));
    return () => {
      commits.forEach((commit) => {
        commit();
      });
      current = id;
    };
  };
}
