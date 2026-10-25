import { readCameraPose } from "../../shared/camera-pose.js";
import type { MotionFrame } from "@aporia/scene-runtime/motion";
import type { FigureViewState } from "../../../src/shared/types.js";
import { loadProjectAssets } from "./project-assets.js";
import type { ExternalSlot } from "@aporia/scene-runtime";
import type { StageContext, StageHandle } from "@aporia/scene-stage";
import { stageParameterRanges } from "../../../src/shared/stage-drags.js";
import { stagePresentation } from "../../../src/shared/stage-presentation.js";
import { loadStage } from "./chunks.js";
import type { ExternalsOptions } from "./externals.js";
import type { Mounted } from "./external-types.js";
/** Native stage and sandbox authoring share the same prepared kernel, never generated lesson code. */
export class StageSlot implements Mounted {
  get hasSpatial(): boolean {
    return this.handle?.hasSpatial?.() ?? false;
  }
  readonly prepared: Promise<void>;
  private handle: StageHandle | undefined;
  private disposed = false;
  private scope;
  private presentation;
  private visible = true;
  private selection: readonly string[] = [];
  private highlighted: readonly string[] = [];
  private size;
  constructor(
    private readonly el: HTMLElement,
    private readonly slot: ExternalSlot,
    private readonly options: ExternalsOptions,
  ) {
    this.scope = slot.scope;
    this.presentation = options.presentation;
    this.size = {
      width: el.clientWidth || slot.box.width,
      height: el.clientHeight || slot.box.height,
    };
    el.setAttribute("aria-busy", "true");
    this.prepared = this.mount()
      .catch((error: unknown) => {
        if (this.disposed) return;
        const fallback = slot.props["fallback"],
          caption = slot.props["caption"];
        el.textContent =
          typeof fallback === "string"
            ? fallback
            : typeof caption === "string"
              ? caption
              : options.t("widget.error");
        options.onDegrade((error instanceof Error ? error.message : String(error)).slice(0, 1600));
      })
      .finally(() => {
        el.removeAttribute("aria-busy");
      });
  }
  private async mount(): Promise<void> {
    const composition = this.slot.props["composition"] as { nodes?: { kind?: string }[] };
    const libs = await loadStage(
      this.options.assets,
      needs(composition, ["math", "matrix"]),
      this.el.ownerDocument,
      needs(composition, ["space3d"]),
    );
    const stage = libs.stage.compileStage(composition);
    const assets = await this.assetData();
    const prepared = await libs.stage.prepareWith(stage, libs.math?.typesetMath, undefined, assets);
    if (this.disposed) return;
    const presentation = stagePresentation(this.options.spec, this.slot.id, this.presentation);
    this.handle = libs.stage.mountStage(this.el, composition, {
      context: { ...this.context(), prepared, assets },
      ...(libs.spatial ? { spatial: libs.spatial.mountStageSpatial } : {}),
      onCamera: (id, pose) => {
        this.camera(id, pose);
      },
      ...(presentation ? { presentation } : {}),
      reducedMotion: this.options.reducedMotion,
      onSpatial: () => {
        if (!this.disposed) this.options.onViewAvailability?.();
      },
      ...(this.options.onHeight ? { onHeight: this.options.onHeight } : {}),
      onSelect: (id) => {
        this.selection = [id];
        this.options.onSelect(`${this.slot.id}.${id}`);
      },
      onParam: (name, value, settled) => {
        this.options.onParamInput?.(name, value);
        if (settled) this.options.onParamSettle?.(name, value);
      },
    });
    if (this.options.view) this.restore(this.options.view);
    this.handle.visibility(this.visible);
  }
  private camera(id: string, pose: MotionFrame[string]): void {
    const camera = readCameraPose(pose);
    if (camera) this.options.onView?.(`${this.slot.id}._camera.${id}`, camera);
  }
  private async assetData(): Promise<Record<string, string>> {
    return loadProjectAssets(
      this.options.assets,
      {
        primitives: [{ type: "stage", composition: this.slot.props["composition"] }],
      },
      this.options.project,
    );
  }
  private context(): StageContext {
    const tokens = this.options.theme().tokens;
    return {
      ...this.size,
      namespace: this.slot.id,
      locale: this.options.localization.locale,
      ...(this.options.localization.messages
        ? { messages: this.options.localization.messages }
        : {}),
      params: this.scope,
      parameterRanges: stageParameterRanges(this.options.spec),
      selection: this.selection,
      highlight: this.highlighted,
      theme: {
        mode: this.options.theme().mode,
        ink: tokens["--scene-ink"] ?? "#141a21",
        muted: tokens["--scene-muted"] ?? "#9aa5b1",
        accent: tokens["--scene-accent"] ?? "#0f8b7a",
        tension: tokens["--scene-tension"] ?? "#d85a3a",
        background: tokens["--scene-surface"] ?? "#ffffff",
      },
    };
  }
  restore(view: FigureViewState): void {
    const handle = this.handle;
    if (!handle) return;
    if (view.parameters?.length) handle.input?.(this.scope, view.parameters);
    const prefix = `${this.slot.id}._camera.`;
    for (const [ref, pose] of Object.entries(view.cameras ?? {}))
      if (ref.startsWith(prefix))
        handle.restoreCamera(ref.slice(prefix.length), {
          position: pose.position,
          target: pose.target,
          ...(pose.quaternion ? { quaternion: pose.quaternion } : {}),
          ...(pose.distance === undefined ? {} : { distance: pose.distance }),
        });
  }
  reset(): void {
    this.handle?.resetView();
  }
  prepareHandoff(prior: Mounted): { commit(): void; activate(): void } | undefined {
    if (!(prior instanceof StageSlot)) return;
    const appearance = prior.handle?.appearance?.();
    return appearance ? this.handle?.prepareHandoff?.(appearance) : undefined;
  }
  present(id: string | undefined, animate: boolean): void {
    this.preparePresentation(id, animate)();
  }
  preparePresentation(id: string | undefined, animate: boolean): () => void {
    const commit = id ? this.handle?.preparePresentation?.(id, animate) : undefined;
    return () => {
      this.presentation = id;
      if (commit) commit();
      else if (id) this.handle?.present(id, animate);
    };
  }
  update(scope: Readonly<Record<string, number>>): void {
    this.scope = scope;
    this.handle?.update({ params: scope });
  }
  input(scope: Readonly<Record<string, number>>, names?: readonly string[]): void {
    this.scope = scope;
    this.handle?.input?.(scope, names);
  }
  select(ids: readonly string[]): void {
    this.selection = ids
      .filter((id) => id.startsWith(this.slot.id + "."))
      .map((id) => id.slice(this.slot.id.length + 1));
    this.handle?.update({ selection: this.selection });
  }
  focus(ids: readonly string[]): void {
    this.highlighted = ids
      .filter((id) => id.startsWith(this.slot.id + "."))
      .map((id) => id.slice(this.slot.id.length + 1));
    this.handle?.update({ highlight: this.highlighted });
  }
  highlight(ids: readonly string[]): void {
    this.focus(ids);
  }
  reveal(): void {
    /* The scene runtime withholds unrevealed stage regions. */
  }
  retheme(): void {
    this.handle?.update(this.context());
  }
  resize(width: number, height: number): void {
    this.size = { width, height };
    this.handle?.update(this.size);
  }
  visibility(visible: boolean): void {
    this.visible = visible;
    this.handle?.visibility(visible);
  }
  dispose(): void {
    this.disposed = true;
    this.handle?.dispose();
  }
}

function needs(composition: { nodes?: { kind?: string }[] }, kinds: readonly string[]): boolean {
  return composition.nodes?.some((n) => kinds.includes(n.kind ?? "")) ?? false;
}
