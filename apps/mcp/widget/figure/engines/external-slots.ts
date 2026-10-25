import type { Space3dEngine, CameraPose, CameraCue } from "@aporia/scene-3d";
import type { ExternalSlot } from "@aporia/scene-runtime";
import { listAt, num, str } from "../../shared/read.js";
import { isSandboxLib, loadSpace3d, sandboxScripts } from "./chunks.js";
import type { ExternalsOptions, SandboxReadoutDecl } from "./externals.js";
import type { Mounted } from "./external-types.js";
import { mountSpace3dSlot, type Space3dSlot } from "./space3d.js";
import { mountSandbox, type SandboxHandle } from "./sandbox/host.js";
import { loadProjectAssets } from "./project-assets.js";
import { stageParameterRanges } from "../../../src/shared/stage-drags.js";

export const sandboxReadouts = (props: unknown): SandboxReadoutDecl[] =>
  listAt(props, "readouts").flatMap((r) => {
    const item = r as Record<string, unknown>,
      key = str(item["key"]),
      label = str(item["label"]) ?? key,
      unit = str(item["unit"]);
    return key && label ? [{ key, label, ...(unit ? { unit } : {}) }] : [];
  });
function dragOptions(o: ExternalsOptions, id: string) {
  return {
    drags: (o.drags ?? [])
      .filter((d) => d.target.startsWith(id + "."))
      .map((d) => ({ ...d, target: d.target.slice(id.length + 1) })),
    ...(o.onParamInput === undefined ? {} : { onParamInput: o.onParamInput }),
    ...(o.onParamSettle === undefined ? {} : { onParamSettle: o.onParamSettle }),
  };
}
class Spatial implements Mounted {
  get hasSpatial(): boolean {
    return !this.disposed && this.mounted?.rung === "webgl";
  }
  readonly prepared: Promise<void>;
  private mounted: Space3dSlot | undefined;
  private engine: Space3dEngine | undefined;
  private scope;
  private focused: readonly string[] = [];
  private size;
  private disposed = false;
  private pose: CameraPose | undefined;
  private cue: CameraCue | undefined;
  private selected: readonly string[] = [];
  private visible = true;
  constructor(
    private readonly el: HTMLElement,
    private readonly slot: ExternalSlot,
    private readonly o: ExternalsOptions,
  ) {
    this.scope = slot.scope;
    this.cue = o.cameras?.[slot.id];
    this.pose = o.view?.cameras?.[slot.id];
    this.size = {
      width: Math.max(1, el.clientWidth || slot.box.width),
      height: Math.max(1, el.clientHeight || slot.box.height),
    };
    this.prepared = loadSpace3d(o.assets, el.ownerDocument).then((engine) => {
      this.engine = engine;
      this.mount();
    });
  }
  private mount(): void {
    if (this.disposed) return;
    this.pose = this.mounted?.snapshot?.() ?? this.pose;
    this.mounted?.dispose();
    this.el.replaceChildren();
    this.mounted = mountSpace3dSlot(this.el, this.engine, this.slot.props, this.options());
    this.mounted.focus(this.focused);
    this.mounted.select?.(this.selected);
    this.restoreCamera();
    this.mounted.setVisible?.(this.visible);
    this.o.onViewAvailability?.();
    if (this.mounted.reason) this.o.onDegrade(this.mounted.reason);
  }
  private restoreCamera(): void {
    const cue = this.pose ?? this.cue;
    if (cue) this.mounted?.frame?.(cue, false);
  }
  private options() {
    return {
      ...dragOptions(this.o, this.slot.id),
      scope: this.scope,
      reducedMotion: this.o.reducedMotion,
      localization: this.o.localization,
      t: this.o.t,
      ...this.size,
      onSelect: (id: string | null) => {
        if (id) this.o.onSelect(this.slot.id + "." + id);
      },
      onView: (pose: CameraPose) => {
        this.pose = pose;
        this.o.onView?.(this.slot.id, pose);
      },
    };
  }
  reset(): void {
    this.mounted?.reset?.();
  }
  frame(cue: CameraCue, animate: boolean): void {
    this.cue = cue;
    this.pose = undefined;
    this.mounted?.frame?.(cue, animate);
  }
  highlight(ids: readonly string[]): void {
    this.mounted?.highlight?.(this.localIds(ids));
  }
  select(ids: readonly string[]): void {
    this.selected = this.localIds(ids);
    this.mounted?.select?.(this.selected);
  }
  focus(ids: readonly string[]): void {
    this.focused = this.localIds(ids);
    this.mounted?.focus(this.focused);
  }
  private localIds(ids: readonly string[]) {
    return ids
      .filter((id) => id.startsWith(this.slot.id + "."))
      .map((id) => id.slice(this.slot.id.length + 1));
  }
  update(scope: Readonly<Record<string, number>>): void {
    this.scope = scope;
    this.mounted?.update(scope);
  }
  reveal(): void {
    /* Native withheld geometry is resolved by the scene. */
  }
  retheme(): void {
    if (this.mounted) this.mount();
  }
  visibility(visible: boolean): void {
    this.visible = visible;
    this.mounted?.setVisible?.(visible);
  }
  resize(width: number, height: number): void {
    this.size = { width, height };
    this.mounted?.resize(width, height);
  }
  dispose(): void {
    this.disposed = true;
    this.mounted?.dispose();
  }
}
class Program implements Mounted {
  readonly prepared: Promise<void>;
  private settle: () => void = () => undefined;
  private assets: Readonly<Record<string, string>> = {};
  private handle: SandboxHandle | undefined;
  private disposed = false;
  private scope;
  private revealed;
  private presentation;
  private visible = true;
  constructor(
    private readonly el: HTMLElement,
    private readonly slot: ExternalSlot,
    private readonly o: ExternalsOptions,
  ) {
    this.scope = slot.scope;
    this.revealed = o.revealed;
    this.presentation = o.presentation;
    this.prepared = new Promise((resolve) => {
      this.settle = resolve;
    });
    const opts = this.options();
    void Promise.all([
      sandboxScripts(opts.libs, o.assets),
      loadProjectAssets(
        o.assets,
        { primitives: [{ type: "sandbox", assets: slot.props["assets"] }] },
        o.project,
      ),
    ])
      .then(([scripts, assets]) => {
        if (this.disposed) return;
        this.assets = assets;
        if (!scripts) {
          this.fail("runtime");
          return;
        }
        this.handle = mountSandbox(el, {
          ...opts,
          scripts,
          init: this.init(),
          onReady: () => {
            this.ready();
          },
        });
      })
      .catch(() => {
        if (!this.disposed) this.fail("resources");
      });
  }
  private init() {
    return {
      assets: this.assets,
      ...(this.o.localization.messages ? { messages: this.o.localization.messages } : {}),
      visible: this.visible,
      selection: this.localIds(this.o.view?.selection ?? []),
      params: this.scope,
      parameterRanges: stageParameterRanges(this.o.spec),
      readerParameters: this.o.view?.parameters,
      revealed: this.revealed,
      reducedMotion: this.o.reducedMotion,
      theme: this.o.theme(),
      locale: this.o.localization.locale,
      ...(this.presentation === undefined ? {} : { presentation: this.presentation }),
      ...(this.o.view?.cameras?.[this.slot.id] === undefined
        ? {}
        : { camera: this.o.view.cameras[this.slot.id] }),
    };
  }
  private options() {
    const decls = new Map(sandboxReadouts(this.slot.props).map((d) => [d.key, d]));
    return {
      title: str(this.slot.props["fallback"]) ?? this.slot.id,
      code: str(this.slot.props["code"]) ?? "",
      libs: listAt(this.slot.props, "libs").filter(isSandboxLib),
      aspect:
        num(this.slot.props["aspect"]) ?? this.slot.box.width / Math.max(1, this.slot.box.height),
      ...(this.o.onHeight ? { onHeight: this.o.onHeight } : {}),
      onFail: (reason: string) => {
        this.fail(reason);
      },
      onSelect: (id: string) => {
        this.o.onSelect(this.slot.id + "." + id);
      },
      onCamera: (pose: CameraPose) => {
        this.o.onView?.(this.slot.id, pose);
      },
      onReadout: (key: string, value: string | number | boolean) => {
        const decl = decls.get(key);
        if (decl) this.o.onReadout(decl, value);
      },
      onParam: (key: string, value: number, settled: boolean) => {
        if (!(key in this.scope)) return;
        this.o.onParamInput?.(key, value);
        if (settled) this.o.onParamSettle?.(key, value);
      },
    };
  }
  private ready(): void {
    this.settle();
    this.handle?.setParams(this.scope);
    this.retheme();
    this.visibility(this.visible);
    if (this.revealed) this.reveal();
  }
  private fail(reason: string): void {
    this.settle();
    this.handle?.dispose();
    this.handle = undefined;
    const p = this.el.ownerDocument.createElement("p");
    p.className = "external-fallback";
    p.textContent = str(this.slot.props["fallback"]) ?? this.o.t("widget.sandbox.failed");
    this.el.replaceChildren(p);
    this.o.onDegrade(`${this.o.t("widget.sandbox.failed")} (${reason})`);
  }
  frame(cue: CameraCue): void {
    if (cue.position?.length === 3 && cue.target?.length === 3)
      this.handle?.send({
        type: "camera",
        pose: {
          position: cue.position as CameraPose["position"],
          target: cue.target as CameraPose["target"],
        },
      });
  }
  present(id: string | undefined, animate: boolean): void {
    const from = this.presentation;
    this.presentation = id;
    this.handle?.send({ type: "presentation", change: { id, from, animate } });
  }
  update(scope: Readonly<Record<string, number>>): void {
    this.scope = scope;
    this.handle?.setParams(scope);
  }
  input(scope: Readonly<Record<string, number>>, names?: readonly string[]): void {
    this.scope = scope;
    this.handle?.setParams(scope, "reader", names);
  }
  restore(view: NonNullable<ExternalsOptions["view"]>): void {
    if (view.parameters?.length) this.handle?.setParams(this.scope, "reader", view.parameters);
  }
  reveal(): void {
    this.revealed = true;
    this.handle?.send({ type: "reveal" });
  }
  retheme(): void {
    this.handle?.send({ type: "theme", theme: this.o.theme() });
  }
  visibility(visible: boolean): void {
    this.visible = visible;
    this.handle?.send({ type: "visibility", visible });
  }
  private localIds(ids: readonly string[]) {
    return ids
      .filter((id) => id.startsWith(this.slot.id + "."))
      .map((id) => id.slice(this.slot.id.length + 1));
  }
  select(ids: readonly string[]): void {
    this.handle?.send({ type: "selection", ids: this.localIds(ids) });
  }
  focus(ids: readonly string[]): void {
    this.handle?.send({ type: "focus", ids: this.localIds(ids) });
  }
  resize(): void {
    /* The sandbox host observes its container. */
  }
  dispose(): void {
    this.disposed = true;
    this.settle();
    this.handle?.dispose();
  }
}
export const mountSpatial = (el: HTMLElement, slot: ExternalSlot, o: ExternalsOptions): Mounted =>
  new Spatial(el, slot, o);
export const mountProgram = (el: HTMLElement, slot: ExternalSlot, o: ExternalsOptions): Mounted =>
  new Program(el, slot, o);
