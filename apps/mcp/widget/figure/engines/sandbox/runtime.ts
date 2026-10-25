import type * as SpatialAPI from "@aporia/scene-stage/spatial";
import { sandboxStage, type StageFacade, type StageLibrary } from "./stage.js";
import type { Typesetter } from "@aporia/scene-stage";
import type { CameraPose } from "../../../../src/shared/types.js";
import { createMotion, interpolate, samplePath, type Motion } from "@aporia/scene-runtime/motion";
import {
  sequence,
  parallel,
  stagger,
  tween,
  wait,
  marker,
  keyframes,
  mix,
  easingAt,
} from "@aporia/scene-runtime/motion";
// Runs INSIDE the sandboxed iframe (bundled on its own as an IIFE). Waits for the shell's channel, builds the `ctx` of
// the sandbox API and calls the program's default export. Nothing here can reach the shell except through the port.
import {
  CONNECT,
  type FromSandbox,
  type SandboxInit,
  type ToSandbox,
  type PresentationChange,
} from "./protocol.js";
import { preserveFocus } from "./focus.js";
import { SETUP_GLOBAL } from "./srcdoc.js";

type Listener<T> = (value: T, source?: "reader", names?: readonly string[]) => void;

const motionHelpers = {
  interpolate,
  samplePath,
  sequence,
  parallel,
  stagger,
  tween,
  wait,
  marker,
  keyframes,
  mix,
  easingAt,
};
export interface SandboxCtx {
  readerParameters?: SandboxInit["readerParameters"];
  readonly parameterRanges?: SandboxInit["parameterRanges"];
  readonly assets: Readonly<Record<string, string>>;
  readonly messages?: Readonly<Record<string, string>>;
  stage?: StageFacade;
  readonly motion: Motion & typeof motionHelpers;
  visible: boolean;
  presentation: string | undefined;
  readonly locale: string;
  camera: CameraPose | undefined;
  selection: readonly string[];
  onSelection(cb: Listener<readonly string[]>): () => void;
  onFocus(cb: Listener<readonly string[]>): () => void;
  onCamera(cb: Listener<CameraPose>): () => void;
  setCamera(pose: CameraPose): void;
  onPresentation(cb: Listener<PresentationChange>): () => void;
  onDispose(cb: () => void): () => void;
  onVisibility(cb: Listener<boolean>): () => void;
  readonly root: HTMLElement;
  size: SandboxInit["size"];
  params: Readonly<Record<string, number>>;
  revealed: boolean;
  readonly reducedMotion: boolean;
  theme: SandboxInit["theme"];
  readonly lib: Readonly<Record<string, unknown>>;
  onParams(cb: Listener<Readonly<Record<string, number>>>): () => void;
  onReveal(cb: Listener<void>): () => void;
  onTheme(cb: Listener<SandboxInit["theme"]>): () => void;
  onResize(cb: Listener<SandboxInit["size"]>): () => void;
  setReadout(key: string, value: string | number | boolean): void;
  setParam(key: string, value: number, settled?: boolean): void;
  select(id: string): void;
}

type Setup = (ctx: SandboxCtx) => unknown;

interface Globals {
  readonly [SETUP_GLOBAL]?: Setup;
  readonly __aporiaLoadError?: string;
  readonly THREE?: unknown;
  readonly d3?: unknown;
  readonly __aporiaStage?: StageLibrary;
  readonly __aporiaStage3d?: typeof SpatialAPI;
  readonly __aporiaMath?: { typesetMath: Typesetter };
}

const globals = globalThis as unknown as Globals;

function listeners<T>(): {
  add: (cb: Listener<T>) => () => void;
  emit: (v: T, source?: "reader", names?: readonly string[]) => void;
} {
  const set = new Set<Listener<T>>();
  return {
    add: (cb) => {
      set.add(cb);
      return () => {
        set.delete(cb);
      };
    },
    emit: (v, source, names) => {
      preserveFocus(document, () => {
        for (const cb of [...set]) cb(v, source, names);
      });
    },
  };
}

const lib = Object.fromEntries(
  Object.entries({ three: globals.THREE, d3: globals.d3 }).filter((e) => e[1] !== undefined),
);

function signals() {
  return {
    selection: listeners<readonly string[]>(),
    focus: listeners<readonly string[]>(),
    params: listeners<Readonly<Record<string, number>>>(),
    reveal: listeners<undefined>(),
    theme: listeners<SandboxInit["theme"]>(),
    resize: listeners<SandboxInit["size"]>(),
    presentation: listeners<PresentationChange>(),
    camera: listeners<CameraPose>(),
    visibility: listeners<boolean>(),
    dispose: listeners<undefined>(),
  };
}
type Signals = ReturnType<typeof signals>;
type Send = (m: FromSandbox) => void;
function context(init: SandboxInit, events: Signals, motion: Motion, send: Send): SandboxCtx {
  const ctx: SandboxCtx = {
    readerParameters: init.readerParameters,
    parameterRanges: init.parameterRanges,
    assets: init.assets ?? {},
    ...(init.messages ? { messages: init.messages } : {}),
    motion: Object.assign(motion, motionHelpers),
    visible: init.visible ?? true,
    presentation: init.presentation,
    locale: init.locale ?? "en",
    camera: init.camera,
    selection: init.selection ?? [],
    onSelection: events.selection.add,
    onFocus: events.focus.add,
    onCamera: events.camera.add,
    setCamera: (pose) => {
      ctx.camera = pose;
      send({ type: "camera", pose });
    },
    onPresentation: events.presentation.add,
    onVisibility: events.visibility.add,
    onDispose: (cb) => {
      return events.dispose.add(cb);
    },
    root: document.getElementById("root") ?? document.body,
    size: init.size,
    params: init.params,
    revealed: init.revealed,
    reducedMotion: init.reducedMotion,
    theme: init.theme,
    lib,
    onParams: events.params.add,
    onReveal: events.reveal.add,
    onTheme: events.theme.add,
    onResize: events.resize.add,
    setReadout: (key, value) => {
      send({ type: "readout", key, value });
    },
    setParam: (key, value, settled = true) => {
      send({ type: "param", key, value, settled });
    },
    select: (id) => {
      send({ type: "select", id });
    },
  };
  if (globals.__aporiaStage)
    ctx.stage = sandboxStage(
      ctx,
      {
        ...globals.__aporiaStage,
        ...(globals.__aporiaStage3d ? { spatial: globals.__aporiaStage3d.mountStageSpatial } : {}),
      },
      globals.__aporiaMath?.typesetMath,
      (value) => {
        send({ type: "height", value });
      },
    );
  return ctx;
}
function makeCtx(
  port: MessagePort,
  init: SandboxInit,
): { ctx: SandboxCtx; on: (m: ToSandbox) => void } {
  const events = signals();
  const motion = browserMotion(init);
  const ctx = context(init, events, motion, (m) => {
    port.postMessage(m);
  });
  const handlers = handlersFor(port, ctx, events);
  return {
    ctx,
    on: (m) => {
      (handlers[m.type] as (x: ToSandbox) => void)(m);
    },
  };
}

/** Content changes need not leave the controls below a mostly empty frame. */
function observeContent(root: HTMLElement, port: MessagePort): () => void {
  let last = 0;
  const measure = (): void => {
    const top = root.getBoundingClientRect().top;
    const bottom = Math.max(
      top,
      ...Array.from(root.children).map((child) => child.getBoundingClientRect().bottom),
    );
    const height = Math.ceil(bottom - top);
    if (height < 1 || height === last) return;
    last = height;
    port.postMessage({ type: "height", value: height });
  };
  const mutations = new MutationObserver(measure);
  mutations.observe(root, {
    childList: true,
    subtree: true,
    characterData: true,
  });
  const sizes = new ResizeObserver(measure);
  sizes.observe(root);
  measure();
  return () => {
    mutations.disconnect();
    sizes.disconnect();
  };
}

async function start(port: MessagePort, init: SandboxInit): Promise<void> {
  const send = (m: FromSandbox): void => {
    port.postMessage(m);
  };
  const setup = globals[SETUP_GLOBAL];
  if (globals.__aporiaLoadError || typeof setup !== "function") {
    send({ type: "error", message: globals.__aporiaLoadError ?? "no setup function" });
    return;
  }
  const { ctx, on } = makeCtx(port, init);
  port.onmessage = (e: MessageEvent<ToSandbox>) => {
    on(e.data);
  };
  try {
    const cleanup = await setup(ctx);
    if (typeof cleanup === "function") ctx.onDispose(cleanup as () => void);
    ctx.onDispose(observeContent(ctx.root, port));
    send({ type: "ready" });
  } catch (error) {
    send({ type: "error", message: error instanceof Error ? error.message : String(error) });
  }
}

function connect(e: MessageEvent): void {
  const port = e.ports[0];
  if (e.data !== CONNECT || !port) return;
  window.removeEventListener("message", connect);
  window.addEventListener("error", (ev) => {
    port.postMessage({ type: "error", message: ev.message });
  });
  port.onmessage = (m: MessageEvent<ToSandbox>) => {
    if (m.data.type === "init") void start(port, m.data);
  };
}

window.addEventListener("message", connect);

function browserMotion(init: SandboxInit): Motion {
  return createMotion(
    {
      now: () => performance.now(),
      request: (cb) => requestAnimationFrame(cb),
      cancel: (id) => {
        cancelAnimationFrame(id as number);
      },
    },
    init.reducedMotion,
  );
}

type Handlers = { readonly [K in ToSandbox["type"]]: (m: Extract<ToSandbox, { type: K }>) => void };
function handlersFor(port: MessagePort, ctx: SandboxCtx, events: Signals): Handlers {
  return {
    init: () => undefined,
    selection: (m) => {
      ctx.selection = m.ids;
      events.selection.emit(m.ids);
    },
    focus: (m) => {
      events.focus.emit(m.ids);
    },
    presentation: (m) => {
      ctx.motion.cancel();
      ctx.readerParameters = [];
      ctx.presentation = m.change.id;
      events.presentation.emit(m.change);
    },
    visibility: (m) => {
      ctx.visible = m.visible;
      if (m.visible) ctx.motion.resume();
      else ctx.motion.pause();
      events.visibility.emit(m.visible);
    },
    camera: (m) => {
      ctx.camera = m.pose;
      events.camera.emit(m.pose);
    },
    dispose: () => {
      ctx.motion.dispose();
      events.dispose.emit(undefined);
      port.close();
    },
    params: (m) => {
      ctx.params = m.params;
      if (m.source === "reader")
        ctx.readerParameters = [
          ...new Set([...(ctx.readerParameters ?? []), ...(m.names ?? Object.keys(m.params))]),
        ];
      events.params.emit(m.params, m.source, m.names);
    },
    reveal: () => {
      ctx.revealed = true;
      events.reveal.emit(undefined);
    },
    theme: (m) => {
      ctx.theme = m.theme;
      events.theme.emit(m.theme);
    },
    size: (m) => {
      ctx.size = m.size;
      events.resize.emit(m.size);
    },
  };
}
