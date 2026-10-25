import type * as StageAPI from "@aporia/scene-stage";
import type { StageContext, StageMountOptions, StageHandle, Typesetter } from "@aporia/scene-stage";
import type { SandboxCtx } from "./runtime.js";
export type StageLibrary = typeof StageAPI;
export interface StageFacade extends StageLibrary {
  mount(
    definition: unknown,
    options?: Omit<StageMountOptions, "context"> & { host?: HTMLElement },
  ): Promise<StageHandle>;
}
export function sandboxStage(
  ctx: SandboxCtx,
  engine: StageLibrary,
  typeset: Typesetter | undefined,
  height: (value: number) => void,
): StageFacade {
  return {
    ...engine,
    mount: async (definition, options = {}) => {
      const life: { disposed: boolean; handle: StageHandle | undefined } = {
        disposed: false,
        handle: undefined,
      };
      const subscriptions: (() => void)[] = [];
      let visible = ctx.visible;
      subscriptions.push(
        ctx.onVisibility((value) => {
          visible = value;
          life.handle?.visibility(value);
        }),
      );
      const dispose = (): void => {
        if (life.disposed) return;
        life.disposed = true;
        subscriptions.splice(0).forEach((stop) => {
          stop();
        });
        life.handle?.dispose();
      };
      subscriptions.push(ctx.onDispose(dispose));
      try {
        const compiled = engine.compileStage(definition),
          prepared = await engine.prepareWith(compiled, typeset);
        if (life.disposed) throw new Error("stage disposed before preparation completed");
        const mounted = engine.mountStage(options.host ?? ctx.root, definition, {
          ...options,
          context: { ...context(ctx), prepared },
          onHeight: height,
          reducedMotion: ctx.reducedMotion,
          onParam: (name, value, settled) => {
            ctx.params = { ...ctx.params, [name]: value };
            ctx.setParam(name, value, settled);
          },
          onSelect: (id) => {
            ctx.selection = [id];
            ctx.select(id);
          },
        });
        life.handle = mounted;
        subscriptions.push(...bindStage(ctx, mounted, options));
        mounted.visibility(visible);
        return { ...mounted, dispose };
      } catch (error) {
        dispose();
        throw error;
      }
    },
  };
}
function context(ctx: SandboxCtx): StageContext {
  const t = ctx.theme.tokens;
  return {
    ...ctx.size,
    locale: ctx.locale,
    params: ctx.params,
    selection: ctx.selection,
    theme: {
      mode: ctx.theme.mode,
      ink: t["--scene-ink"] ?? "#141a21",
      muted: t["--scene-muted"] ?? "#9aa5b1",
      accent: t["--scene-accent"] ?? "#0f8b7a",
      tension: t["--scene-tension"] ?? "#d85a3a",
      background: t["--scene-surface"] ?? "#ffffff",
    },
  };
}

function bindStage(
  ctx: SandboxCtx,
  mounted: StageHandle,
  options: NonNullable<Parameters<StageFacade["mount"]>[1]>,
): (() => void)[] {
  const stops: (() => void)[] = [];
  stops.push(
    ctx.onParams((params) => {
      mounted.update({ params });
    }),
  );
  stops.push(
    ctx.onResize((size) => {
      mounted.update(size);
    }),
  );
  stops.push(
    ctx.onTheme(() => {
      mounted.update(context(ctx));
    }),
  );
  stops.push(
    ctx.onSelection((selection) => {
      mounted.update({ selection });
    }),
  );
  stops.push(
    ctx.onFocus((highlight) => {
      mounted.update({ highlight });
    }),
  );
  stops.push(
    ctx.onPresentation((change) => {
      if (change.id && options.presentation) mounted.present(change.id, change.animate);
    }),
  );
  if (ctx.presentation && options.presentation) mounted.present(ctx.presentation);
  return stops;
}
