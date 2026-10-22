// space3d slots: the scene-3d engine (loaded on demand) over a reserved box, walking the ladder of docs/SCENES.md §3.4:
// WebGL → isometric SVG (`toIsoSvg`) → table (`toTable`, or the authored objects when the engine never loaded). The rung
// used and its reason are reported to the shell, which shows them as the degraded notice.
import type { Space3dProps } from "@aporia/core/generated";
import type { Space3dOptions, Space3dEngine, Space3dHandle } from "@aporia/scene-3d";

import type { Localization } from "../../../src/shared/types.js";
import type { MessageKey, Translate } from "../../shared/i18n.js";
import { isRecord, listAt, str } from "../../shared/read.js";

export type Space3dRung = "webgl" | "iso" | "table";
type Scope = Readonly<Record<string, number>>;

export interface Space3dSlotOptions {
  readonly drags?: Space3dOptions["drags"];
  readonly onParamInput?: Space3dOptions["onParamInput"];
  readonly onParamSettle?: Space3dOptions["onParamSettle"];
  readonly scope: Scope;
  readonly reducedMotion: boolean;
  /** The person's locale and translations, handed to the engine for the words it writes. */
  readonly localization: Localization;
  readonly t: Translate;
  readonly width: number;
  readonly height: number;
  readonly onView?: Space3dOptions["onView"];
  readonly onSelect?: (objectId: string | null) => void;
}

/** One mounted slot, whatever the rung; every method is safe after `dispose`. */
export interface Space3dSlot {
  frame?: Space3dHandle["frame"];
  select?: Space3dHandle["select"];
  highlight?: Space3dHandle["highlight"];
  snapshot?: Space3dHandle["snapshot"];
  setVisible?: Space3dHandle["setVisible"];
  reset?(): void;
  readonly rung: Space3dRung;
  readonly reason?: string;
  update(scope: Scope): void;
  focus(ids: readonly string[]): void;
  resize(width: number, height: number): void;
  describe(): string;
  dispose(): void;
}

interface TableLike {
  readonly columns: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

const FUNCTIONS = ["supported", "mount", "toIsoSvg", "toTable"] as const;

/** True when a loaded value has the scene-3d engine API. O(1). */
export function isSpace3dEngine(m: unknown): m is Space3dEngine {
  return isRecord(m) && FUNCTIONS.every((f) => typeof m[f] === "function");
}

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

/** Which rung to draw with: WebGL when the engine loaded and the device has WebGL2, else iso, else a table. O(1). */
export function chooseRung(engine: Space3dEngine | undefined): {
  rung: Space3dRung;
  reason?: MessageKey;
} {
  if (!engine) return { rung: "table", reason: "widget.3d.unavailable" };
  if (!safe(() => engine.supported(), false)) return { rung: "iso", reason: "widget.3d.noWebgl" };
  return { rung: "webgl" };
}

/** Rows naming each authored object, for when not even the engine could load. O(objects). */
export function objectsTable(props: Readonly<Record<string, unknown>>, t: Translate): TableLike {
  const rows = listAt(props, "objects").flatMap((o) =>
    isRecord(o) ? [[str(o["id"]) ?? "", str(o["shape"]) ?? "", str(o["label"]) ?? ""]] : [],
  );
  return {
    columns: [t("widget.table.object"), t("widget.table.shape"), t("widget.table.label")],
    rows,
  };
}

/** A plain table element. O(cells). */
export function tableElement(t: TableLike, caption?: string): HTMLTableElement {
  const table = document.createElement("table");
  table.className = "fallback-table";
  if (caption) table.createCaption().textContent = caption;
  const head = table.createTHead().insertRow();
  for (const c of t.columns) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = c;
    head.append(th);
  }
  const body = table.createTBody();
  for (const r of t.rows) {
    const row = body.insertRow();
    for (const c of r) row.insertCell().textContent = c;
  }
  return table;
}

const STATIC = {
  focus: (): void => undefined,
  resize: (): void => undefined,
  dispose: (): void => undefined,
};

function tableSlot(el: HTMLElement, table: TableLike, reason: string): Space3dSlot {
  el.replaceChildren(tableElement(table));
  const text = table.rows.map((r) => r.filter(Boolean).join(" ")).join("; ");
  return { ...STATIC, rung: "table", reason, update: () => undefined, describe: () => text };
}

function isoSlot(
  el: HTMLElement,
  engine: Space3dEngine,
  props: Space3dProps,
  o: Space3dSlotOptions & { reason: string },
): Space3dSlot {
  let size = { width: o.width, height: o.height };
  let scope = o.scope;
  const draw = (): void => {
    el.innerHTML = safe(() => engine.toIsoSvg(props, scope, size.width, size.height), "");
  };
  draw();
  if (el.innerHTML === "") {
    return tableSlot(
      el,
      safe(() => engine.toTable(props, scope, o.localization), objectsTable(props, o.t)),
      o.reason,
    );
  }
  return {
    ...STATIC,
    rung: "iso",
    reason: o.reason,
    update: (next) => {
      scope = next;
      draw();
    },
    resize: (width, height) => {
      size = { width, height };
      draw();
    },
    describe: () => props.caption ?? "",
  };
}

const webglSlot = (h: Space3dHandle): Space3dSlot => {
  const snapshot = h.snapshot?.bind(h);
  return {
    rung: "webgl",
    select: (ids) => {
      h.select?.(ids);
    },
    frame: (cue, animate) => h.frame?.(cue, animate),
    highlight: (ids) => h.highlight?.(ids),
    ...(snapshot === undefined ? {} : { snapshot }),
    setVisible: (visible) => h.setVisible?.(visible),
    reset: () => {
      h.reset?.();
    },
    update: (scope) => {
      h.update(scope);
    },
    focus: (ids) => {
      h.focus(ids);
    },
    resize: (w, height) => {
      h.resize(w, height);
    },
    describe: () => safe(() => h.describe(), ""),
    dispose: () => {
      h.dispose();
    },
  };
};

function mountOptions(o: Space3dSlotOptions) {
  return {
    ...(o.drags === undefined ? {} : { drags: o.drags }),
    ...(o.onParamInput === undefined ? {} : { onParamInput: o.onParamInput }),
    ...(o.onParamSettle === undefined ? {} : { onParamSettle: o.onParamSettle }),
    ...(o.onView === undefined ? {} : { onView: o.onView }),
    navigation: false,
    scope: o.scope,
    reducedMotion: o.reducedMotion,
    text: o.localization,
    ...(o.onSelect ? { onSelect: o.onSelect } : {}),
  };
}

/**
 * Mounts one space3d slot in `el`, degrading when the engine, WebGL or the mount fails. `props` were validated by the
 * runtime against the generated schema, so they are read as `Space3dProps`. O(objects) for the first paint.
 */
export function mountSpace3dSlot(
  el: HTMLElement,
  engine: Space3dEngine | undefined,
  rawProps: Readonly<Record<string, unknown>>,
  o: Space3dSlotOptions,
): Space3dSlot {
  const props = rawProps as Space3dProps;
  const choice = chooseRung(engine);
  const reason = o.t(choice.reason ?? "widget.3d.failed");
  if (!engine) return tableSlot(el, objectsTable(rawProps, o.t), reason);
  if (choice.rung !== "webgl") return isoSlot(el, engine, props, { ...o, reason });
  try {
    const handle = engine.mount(el, props, mountOptions(o));
    handle.resize(o.width, o.height);
    return webglSlot(handle);
  } catch (error) {
    el.replaceChildren();
    const detail = error instanceof Error && error.message !== "" ? `: ${error.message}` : "";
    return isoSlot(el, engine, props, { ...o, reason: `${o.t("widget.3d.failed")}${detail}` });
  }
}
