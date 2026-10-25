import type { CameraPose } from "../../../../src/shared/types.js";
// Shell side of the sandbox engine: a nested `<iframe sandbox="allow-scripts" srcdoc>` (opaque origin, no network, no
// access to the shell or the host) driven over a private MessageChannel. Startup is bounded; failures degrade the figure.
import {
  CONNECT,
  STARTUP_MS,
  cleanParams,
  codeProblem,
  readFromSandbox,
  type ReadoutValue,
  type SandboxInit,
  type ToSandbox,
} from "./protocol.js";
import { buildSrcdoc, type ScriptSource } from "./srcdoc.js";

export interface SandboxScripts {
  readonly runtime: ScriptSource;
  readonly libs: Readonly<Record<string, ScriptSource>>;
  readonly scriptOrigin?: string;
}

export interface SandboxMountOptions {
  /** Accessible name of the nested frame, in the person's language. */
  readonly title: string;
  readonly code: string;
  readonly libs: readonly string[];
  readonly aspect: number;
  readonly init: Omit<SandboxInit, "type" | "size">;
  readonly scripts: SandboxScripts;
  readonly onCamera?: (pose: CameraPose) => void;
  readonly onReadout: (key: string, value: ReadoutValue) => void;
  readonly onHeight?: (height: number) => void;
  readonly onParam?: (key: string, value: number, settled: boolean) => void;
  readonly onSelect: (id: string) => void;
  /** Called once: the program failed to load, threw, or did not start in time. */
  readonly onFail: (reason: string) => void;
  readonly onReady?: () => void;
  readonly startupMs?: number;
  readonly loadMs?: number;
}

export interface SandboxHandle {
  readonly frame: HTMLIFrameElement;
  send(message: ToSandbox): void;
  setParams(
    params: Readonly<Record<string, number>>,
    source?: "reader",
    names?: readonly string[],
  ): void;
  dispose(): void;
}

/** The frame fills its slot as the runtime laid it out; a slot with no height yet takes `aspect`. O(1). */
const sizeOf = (el: HTMLElement, aspect: number): SandboxInit["size"] => {
  const width = Math.max(1, Math.round(el.clientWidth || 560));
  return { width, height: Math.round(el.clientHeight) || Math.round(width / aspect) };
};

function frameFor(opts: SandboxMountOptions, size: SandboxInit["size"]): HTMLIFrameElement {
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  frame.setAttribute("title", opts.title);
  frame.className = "sandbox-frame";
  frame.style.height = `${String(size.height)}px`;
  const libs = opts.libs.flatMap((name) => opts.scripts.libs[name] ?? []);
  const origin =
    opts.scripts.scriptOrigin === undefined ? {} : { scriptOrigin: opts.scripts.scriptOrigin };
  frame.srcdoc = buildSrcdoc({ code: opts.code, runtime: opts.scripts.runtime, libs, ...origin });
  return frame;
}

/** Wraps `onFail` so the first problem is reported and later ones are dropped. */
function failOnce(onFail: (reason: string) => void): (reason: string) => void {
  let failed = false;
  return (reason) => {
    if (failed) return;
    failed = true;
    onFail(reason);
  };
}

/** Routes each message from the sandbox to its host callback, stopping the startup timer when the program answers. */
function messageHandlers(
  opts: SandboxMountOptions,
  stop: () => void,
  fail: (reason: string) => void,
) {
  return {
    camera: (m: { pose: CameraPose }) => opts.onCamera?.(m.pose),
    ready: () => {
      stop();
      opts.onReady?.();
    },
    height: (m: { value: number }) => {
      opts.onHeight?.(m.value);
    },
    readout: (m: { key: string; value: ReadoutValue }) => {
      opts.onReadout(m.key, m.value);
    },
    param: (m: { key: string; value: number; settled: boolean }) => {
      opts.onParam?.(m.key, m.value, m.settled);
    },
    select: (m: { id: string }) => {
      opts.onSelect(m.id);
    },
    error: (m: { message: string }) => {
      stop();
      fail(m.message);
    },
  };
}

/** Mounts a figure program in `container`. Problems found before running are reported through `onFail` right away. */
export function mountSandbox(container: HTMLElement, opts: SandboxMountOptions): SandboxHandle {
  const size = sizeOf(container, opts.aspect);
  const frame = frameFor(opts, size);
  const channel = new MessageChannel();
  const fail = failOnce(opts.onFail);
  let timer = setTimeout(() => {
    fail("resource load timeout");
  }, opts.loadMs ?? 30_000);
  let loaded = false;
  const stop = (): void => {
    clearTimeout(timer);
  };
  const send = (m: ToSandbox): void => {
    channel.port1.postMessage(m);
  };
  const handlers = messageHandlers(opts, stop, fail);
  channel.port1.onmessage = (e: MessageEvent) => {
    const m = readFromSandbox(e.data);
    if (m) (handlers[m.type] as (x: typeof m) => void)(m);
  };
  frame.addEventListener("load", () => {
    if (loaded) return;
    loaded = true;
    stop();
    timer = setTimeout(() => {
      fail("startup timeout");
    }, opts.startupMs ?? STARTUP_MS);
    frame.contentWindow?.postMessage(CONNECT, "*", [channel.port2]);
    send({ type: "init", size, ...opts.init, params: cleanParams(opts.init.params) });
  });
  const problem = codeProblem(opts.code);
  if (problem)
    queueMicrotask(() => {
      fail(problem);
    });
  else container.append(frame);
  const observer = new ResizeObserver(() => {
    const next = sizeOf(container, opts.aspect);
    frame.style.height = `${String(next.height)}px`;
    send({ type: "size", size: next });
  });
  observer.observe(container);
  return {
    frame,
    send,
    setParams: (params, source, names) => {
      send(parameterMessage(params, source, names));
    },
    dispose: () => {
      clearTimeout(timer);
      observer.disconnect();
      send({ type: "dispose" });
      channel.port1.close();
      frame.remove();
    },
  };
}
function parameterMessage(
  params: Readonly<Record<string, number>>,
  source?: "reader",
  names?: readonly string[],
): ToSandbox {
  return {
    type: "params",
    params: cleanParams(params),
    ...(source ? { source } : {}),
    ...(names ? { names } : {}),
  };
}
