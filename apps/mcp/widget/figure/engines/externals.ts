// Regions of the figure another engine fills (scene-runtime `ExternalSlot`): a positioned layer per slot over the SVG,
// placed by its box in viewBox units, so it follows the figure at any width. space3d loads its engine on demand;
// sandbox runs the figure's code in a nested sandboxed iframe. A failure degrades the slot and is reported, never thrown.
import type { Space3dOptions, Space3dEngine } from "@aporia/scene-3d";
import type { ExternalSlot } from "@aporia/scene-runtime";

import type { Localization } from "../../../src/shared/types.js";
import type { Translate } from "../../shared/i18n.js";
import { listAt, num, str } from "../../shared/read.js";
import { isSandboxLib, loadSpace3d, sandboxScripts, type AssetSource } from "./chunks.js";
import { mountSandbox, type SandboxHandle } from "./sandbox/host.js";
import type { ReadoutValue, SandboxInit } from "./sandbox/protocol.js";
import { mountSpace3dSlot, type Space3dSlot } from "./space3d.js";

type Scope = Readonly<Record<string, number>>;

/** A sandbox readout as declared by the primitive (`readouts: [{key, label, unit}]`). */
export interface SandboxReadoutDecl {
  readonly key: string;
  readonly label: string;
  readonly unit?: string;
}

export interface ExternalsOptions {
  /** Absolutely positioned layer over the SVG, the same size as the figure. */
  readonly layer: HTMLElement;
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
  readonly reset: () => void;
  /** New scopes after a param change; slots are matched by id. O(slots). */
  update(slots: readonly ExternalSlot[]): void;
  reveal(): void;
  /** Re-places the slots for a figure laid out at `width` × `height`. O(slots). */
  layout(slots: readonly ExternalSlot[], width: number, height: number): void;
  retheme(): void;
  focus(ids: readonly string[]): void;
  dispose(): void;
}

interface Mounted {
  reset?(): void;
  update(scope: Scope): void;
  reveal(): void;
  retheme(): void;
  focus(ids: readonly string[]): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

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

/** Sandbox readout declarations of a slot's props. O(readouts). */
export const sandboxReadouts = (props: unknown): SandboxReadoutDecl[] =>
  listAt(props, "readouts").flatMap((r) => {
    const key = str((r as Record<string, unknown>)["key"]);
    const label = str((r as Record<string, unknown>)["label"]) ?? key;
    const unit = str((r as Record<string, unknown>)["unit"]);
    return key && label ? [{ key, label, ...(unit ? { unit } : {}) }] : [];
  });

const NOOP: Mounted = {
  update: () => undefined,
  reveal: () => undefined,
  retheme: () => undefined,
  focus: () => undefined,
  resize: () => undefined,
  dispose: () => undefined,
};

function fallbackText(el: HTMLElement, text: string): void {
  const p = el.ownerDocument.createElement("p");
  p.className = "external-fallback";
  p.textContent = text;
  el.replaceChildren(p);
}

/** A space3d slot: the engine loads in the background; until then the box shows the skeleton. */
function dragOptions(o: ExternalsOptions, id: string) {
  return {
    drags: (o.drags ?? [])
      .filter((d) => d.target.startsWith(`${id}.`))
      .map((d) => ({ ...d, target: d.target.slice(id.length + 1) })),
    ...(o.onParamInput === undefined ? {} : { onParamInput: o.onParamInput }),
    ...(o.onParamSettle === undefined ? {} : { onParamSettle: o.onParamSettle }),
  };
}

function space3dSlot(el: HTMLElement, slot: ExternalSlot, o: ExternalsOptions): Mounted {
  let mounted: Space3dSlot | undefined;
  let engine: Space3dEngine | undefined;
  let scope = slot.scope;
  let focused: readonly string[] = [];
  let size = {
    width: Math.max(1, el.clientWidth || slot.box.width),
    height: Math.max(1, el.clientHeight || slot.box.height),
  };
  let disposed = false;
  const mount = (): void => {
    if (disposed) return;
    mounted?.dispose();
    el.replaceChildren();
    mounted = mountSpace3dSlot(el, engine, slot.props, {
      ...dragOptions(o, slot.id),
      scope,
      reducedMotion: o.reducedMotion,
      localization: o.localization,
      t: o.t,
      width: size.width,
      height: size.height,
      onSelect: (id) => {
        if (id) o.onSelect(`${slot.id}.${id}`);
      },
    });
    mounted.focus(focused);
    if (mounted.reason) o.onDegrade(mounted.reason);
  };
  void loadSpace3d(o.assets, el.ownerDocument).then((next) => {
    engine = next;
    mount();
  });
  return {
    ...NOOP,
    reset: () => {
      mounted?.reset?.();
    },
    update: (next) => {
      scope = next;
      mounted?.update(next);
    },
    focus: (ids) => {
      focused = ids.map((id) => (id.startsWith(`${slot.id}.`) ? id.slice(slot.id.length + 1) : id));
      mounted?.focus(focused);
    },
    retheme: () => {
      if (mounted) mount();
    },
    resize: (w, h) => {
      size = { width: w, height: h };
      mounted?.resize(w, h);
    },
    dispose: () => {
      disposed = true;
      mounted?.dispose();
    },
  };
}

function sandboxOptions(slot: ExternalSlot, o: ExternalsOptions, fail: (reason: string) => void) {
  const decls = new Map(sandboxReadouts(slot.props).map((d) => [d.key, d]));
  return {
    title: str(slot.props["fallback"]) ?? slot.id,
    code: str(slot.props["code"]) ?? "",
    libs: listAt(slot.props, "libs").filter(isSandboxLib),
    aspect: num(slot.props["aspect"]) ?? slot.box.width / Math.max(1, slot.box.height),
    init: {
      params: slot.scope,
      revealed: o.revealed,
      reducedMotion: o.reducedMotion,
      theme: o.theme(),
    },
    ...(o.onHeight ? { onHeight: o.onHeight } : {}),
    onReadout: (key: string, value: ReadoutValue) => {
      const decl = decls.get(key);
      if (decl) o.onReadout(decl, value);
    },
    onParam: (key: string, value: number, settled: boolean) => {
      if (!(key in slot.scope)) return;
      o.onParamInput?.(key, value);
      if (settled) o.onParamSettle?.(key, value);
    },
    onSelect: o.onSelect,
    onFail: fail,
  };
}

/** A sandbox slot: the program runs in a nested iframe; on failure its `fallback` sentence takes the box. */
function sandboxSlot(el: HTMLElement, slot: ExternalSlot, o: ExternalsOptions): Mounted {
  let handle: SandboxHandle | undefined;
  let disposed = false;
  const fail = (reason: string): void => {
    handle?.dispose();
    handle = undefined;
    fallbackText(el, str(slot.props["fallback"]) ?? o.t("widget.sandbox.failed"));
    o.onDegrade(`${o.t("widget.sandbox.failed")} (${reason})`);
  };
  let scope = slot.scope;
  let revealed = o.revealed;
  const opts = sandboxOptions(slot, o, fail);
  void sandboxScripts(opts.libs, o.assets).then((scripts) => {
    if (disposed) return;
    if (!scripts) fail("runtime");
    else
      handle = mountSandbox(el, {
        ...opts,
        init: { ...opts.init, params: scope, revealed, theme: o.theme() },
        scripts,
        onReady: () => {
          handle?.setParams(scope);
          handle?.send({ type: "theme", theme: o.theme() });
          if (revealed) handle?.send({ type: "reveal" });
        },
      });
  });
  return {
    ...NOOP,
    update: (next) => {
      scope = next;
      handle?.setParams(next);
    },
    reveal: () => {
      revealed = true;
      handle?.send({ type: "reveal" });
    },
    retheme: () => handle?.send({ type: "theme", theme: o.theme() }),
    dispose: () => {
      disposed = true;
      handle?.dispose();
    },
  };
}

const MOUNTERS: Readonly<
  Record<ExternalSlot["type"], (el: HTMLElement, s: ExternalSlot, o: ExternalsOptions) => Mounted>
> = {
  space3d: space3dSlot,
  sandbox: sandboxSlot,
};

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
    return { slot, el, mounted: MOUNTERS[slot.type](el, slot, o) };
  });
  const each = (fn: (m: Mounted) => void): void => {
    entries.forEach((e) => {
      fn(e.mounted);
    });
  };
  return {
    reset: () => {
      each((m) => {
        m.reset?.();
      });
    },
    update: (next) => {
      for (const e of entries) {
        const s = next.find((n) => n.id === e.slot.id);
        if (s) e.mounted.update(s.scope);
      }
    },
    reveal: () => {
      each((m) => {
        m.reveal();
      });
    },
    layout: (next, w, h) => {
      for (const e of entries) {
        placeSlot(e.el, next.find((n) => n.id === e.slot.id) ?? e.slot, w, h);
        e.mounted.resize(
          e.el.clientWidth || e.slot.box.width,
          e.el.clientHeight || e.slot.box.height,
        );
      }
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
    dispose: disposeEntries.bind(undefined, entries),
  };
}
