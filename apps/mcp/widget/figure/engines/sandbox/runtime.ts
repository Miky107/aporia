// Runs INSIDE the sandboxed iframe (bundled on its own as an IIFE). Waits for the shell's channel, builds the `ctx` of
// docs/SCENES.md §5 and calls the program's default export. Nothing here can reach the shell except through the port.
import { CONNECT, type FromSandbox, type SandboxInit, type ToSandbox } from "./protocol.js";
import { SETUP_GLOBAL } from "./srcdoc.js";

type Listener<T> = (value: T) => void;

export interface SandboxCtx {
  readonly root: HTMLElement;
  size: SandboxInit["size"];
  params: Readonly<Record<string, number>>;
  revealed: boolean;
  readonly reducedMotion: boolean;
  theme: SandboxInit["theme"];
  readonly lib: Readonly<Record<string, unknown>>;
  onParams(cb: Listener<Readonly<Record<string, number>>>): void;
  onReveal(cb: Listener<void>): void;
  onTheme(cb: Listener<SandboxInit["theme"]>): void;
  onResize(cb: Listener<SandboxInit["size"]>): void;
  setReadout(key: string, value: string | number | boolean): void;
  select(id: string): void;
}

type Setup = (ctx: SandboxCtx) => unknown;

interface Globals {
  readonly [SETUP_GLOBAL]?: Setup;
  readonly __aporiaLoadError?: string;
  readonly THREE?: unknown;
  readonly d3?: unknown;
}

const globals = globalThis as unknown as Globals;

function listeners<T>(): { add: (cb: Listener<T>) => void; emit: (v: T) => void } {
  const set: Listener<T>[] = [];
  return {
    add: (cb) => set.push(cb),
    emit: (v) => {
      set.forEach((cb) => {
        cb(v);
      });
    },
  };
}

function makeCtx(
  port: MessagePort,
  init: SandboxInit,
): { ctx: SandboxCtx; on: (m: ToSandbox) => void } {
  const send = (m: FromSandbox): void => {
    port.postMessage(m);
  };
  const params = listeners<Readonly<Record<string, number>>>();
  const reveal = listeners<undefined>();
  const theme = listeners<SandboxInit["theme"]>();
  const resize = listeners<SandboxInit["size"]>();
  const lib = Object.fromEntries(
    Object.entries({ three: globals.THREE, d3: globals.d3 }).filter((e) => e[1] !== undefined),
  );
  const ctx: SandboxCtx = {
    root: document.getElementById("root") ?? document.body,
    size: init.size,
    params: init.params,
    revealed: init.revealed,
    reducedMotion: init.reducedMotion,
    theme: init.theme,
    lib,
    onParams: params.add,
    onReveal: reveal.add,
    onTheme: theme.add,
    onResize: resize.add,
    setReadout: (key, value) => {
      send({ type: "readout", key, value });
    },
    select: (id) => {
      send({ type: "select", id });
    },
  };
  const handlers: {
    readonly [K in ToSandbox["type"]]: (m: Extract<ToSandbox, { type: K }>) => void;
  } = {
    init: () => undefined,
    params: (m) => {
      ctx.params = m.params;
      params.emit(m.params);
    },
    reveal: () => {
      ctx.revealed = true;
      reveal.emit(undefined);
    },
    theme: (m) => {
      ctx.theme = m.theme;
      theme.emit(m.theme);
    },
    size: (m) => {
      ctx.size = m.size;
      resize.emit(m.size);
    },
  };
  const on = (m: ToSandbox): void => {
    (handlers[m.type] as (x: ToSandbox) => void)(m);
  };
  return { ctx, on };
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
    await setup(ctx);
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
