import { frameObjects, highlightOnly } from "./session.js";
import { orbitPosition } from "./camera/orbit-state.js";
import type { Space3dProps } from "@aporia/core/generated";
import type { Scene } from "three";
import { translator, type Translator } from "./a11y/i18n.js";
import type { Space3dHandle, Space3dOptions } from "./api.js";
import { createOrbit } from "./camera/orbit-controller.js";
import { bindPieceDrags } from "./interaction/drag.js";
import { pickAt } from "./interaction/pick.js";
import { EMPTY_SELECTION } from "./interaction/selection.js";
import { flatColor, type Space3dTheme } from "./materials/resolve.js";
import { createGraph, disposeGraph, updateGraph, type SceneGraph } from "./render/graph.js";
import { createLoop, type Schedule } from "./render/loop.js";
import type { PickPort, RenderPort } from "./render/ports.js";
import { createCamera, createScene, readTheme, type SceneCamera } from "./render/scene-setup.js";
import { browserSchedule, createWebGLRenderer, observeSize } from "./render/webgl.js";
import {
  frame,
  keyDown,
  refresh,
  resizeView,
  setHighlight,
  tapAt,
  describeSession,
  type Session,
} from "./session.js";

/** The browser-facing parts of a mount. Tests pass fakes; `mount` passes the WebGL and browser ones. */
export interface MountDeps {
  readonly createRenderer: (canvas: HTMLCanvasElement) => RenderPort;
  readonly picker: PickPort;
  readonly schedule: Schedule;
  readonly observe: (
    host: HTMLElement,
    onSize: (width: number, height: number) => void,
  ) => () => void;
}

interface Size {
  readonly width: number;
  readonly height: number;
}

/** Used when the host has no layout yet (zero size), so the first frame still has a drawing buffer. */
const FALLBACK_SIZE: Size = { width: 640, height: 400 };

/** O(1) Host content size in CSS pixels, or the fallback when the host is not laid out yet. */
function sizeOf(host: HTMLElement): Size {
  const { clientWidth, clientHeight } = host;
  return clientWidth > 0 && clientHeight > 0
    ? { width: clientWidth, height: clientHeight }
    : FALLBACK_SIZE;
}

/** O(1) The canvas the renderer draws into: fills the host and takes no touch scrolling of its own. */
function makeCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none";
  return canvas;
}

/** O(1) An offscreen polite live region that focus and selection are announced into. */
function makeLive(): HTMLElement {
  const live = document.createElement("div");
  live.setAttribute("role", "status");
  live.setAttribute("aria-live", "polite");
  live.style.cssText =
    "position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap";
  return live;
}

/** O(1) Makes the host a focusable application region, named by the caption, with its key help. */
function markHost(host: HTMLElement, label: string, help: string): void {
  host.setAttribute("role", "application");
  host.setAttribute("aria-label", label);
  host.setAttribute("aria-description", help);
  host.tabIndex = 0;
}

/** O(1) Undoes `markHost`. */
function unmarkHost(host: HTMLElement): void {
  host.removeAttribute("role");
  host.removeAttribute("aria-label");
  host.removeAttribute("aria-description");
  host.removeAttribute("tabindex");
}

/** Everything a mount builds before it touches the host. */
interface Parts {
  readonly theme: Space3dTheme;
  readonly graph: SceneGraph;
  readonly sceneCam: SceneCamera;
  readonly scene: Scene;
  readonly canvas: HTMLCanvasElement;
  readonly renderer: RenderPort;
  readonly tr: Translator;
  readonly label: string;
}

/**
 * O(objects + vertices) Checks the limits, reads the theme, lays out the camera and lights, and creates the renderer.
 * Nothing here changes the host, so a mount that throws leaves no trace. Complexity note: the scene is built once.
 */
function buildParts(
  host: HTMLElement,
  props: Space3dProps,
  options: Space3dOptions,
  deps: MountDeps,
): Parts {
  const theme = readTheme(host);
  const graph = createGraph(props, options.scope, theme);
  const size = sizeOf(host);
  const sceneCam = createCamera(props, graph.root, options.scope, size.width / size.height);
  const scene = createScene(props, graph.root, theme);
  const canvas = makeCanvas();
  if (!sceneCam.interactive) canvas.style.touchAction = "auto";
  const renderer = deps.createRenderer(canvas);
  renderer.setSize(size.width, size.height);
  const tr = translator(options.text);
  const label = props.caption ?? tr.t("space.name");
  return { theme, graph, sceneCam, scene, canvas, renderer, tr, label };
}

/**
 * O(1) Puts the built parts into the host: canvas, live region and markup, the orbit and the frame loop, and the key
 * listener. The loop is idle until something requests a frame.
 */
function startSession(
  host: HTMLElement,
  parts: Parts,
  options: Space3dOptions,
  deps: MountDeps,
): Session {
  const { theme, graph, sceneCam, scene, canvas, renderer, tr, label } = parts;
  const live = makeLive();
  host.append(canvas, live);
  markHost(host, label, tr.t("keyboard.help"));
  const loop = createLoop(deps.schedule, () => frame(session));
  const orbit = createOrbit(canvas, {
    position: sceneCam.start.position,
    target: sceneCam.start.target,
    damping: !options.reducedMotion,
    interactive: sceneCam.interactive,
    onChange: () => {
      loop.request();
    },
    onTap: (x, y) => {
      tapAt(session, x, y);
    },
  });
  const onKey = (event: KeyboardEvent): void => {
    keyDown(session, event);
  };
  const session: Session = {
    host,
    onKey,
    graph,
    options,
    tr,
    accent: flatColor("accent", theme),
    canvas,
    live,
    scene,
    camera: sceneCam.camera,
    interactive: sceneCam.interactive,
    renderer,
    picker: deps.picker,
    orbit,
    loop,
    selection: EMPTY_SELECTION,
    highlight: new Set(),
  };
  host.addEventListener("keydown", onKey);
  if (options.navigation === true) host.append(navigation(session));
  Object.assign(session, { stopDrags: bindPieceDrags(session) });
  return session;
}

/** Visible affordances for manipulation; these controls belong to the object. */
function navigation(s: Session): HTMLElement {
  const bar = document.createElement("div");
  bar.dataset["spaceNavigation"] = "";
  bar.style.cssText =
    "position:relative;padding:10px 0;display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:space-between;font:12px system-ui;color:var(--scene-text-muted,#5b6670);pointer-events:none";
  const hint = document.createElement("span");
  const selectable = s.graph.entries.some((e) => e.node.pick);
  hint.textContent = s.interactive
    ? s.tr.t(selectable ? "pointer.help" : "pointer.rotate")
    : selectable
      ? s.tr.t("pointer.fixed")
      : "";
  bar.append(hint);
  const selected = document.createElement("span");
  selected.dataset["spaceSelection"] = "";
  bar.append(selected);
  if (s.interactive) {
    const reset = document.createElement("button");
    reset.type = "button";
    reset.textContent = s.tr.t("view.reset");
    reset.style.cssText =
      "pointer-events:auto;min-height:36px;padding:6px 10px;border:1px solid var(--scene-line,#dde3e8);border-radius:8px;background:var(--scene-surface,#fff);color:var(--scene-ink,#141a21);font:inherit;cursor:pointer";
    reset.addEventListener("click", () => {
      s.framing = undefined;
      s.orbit.reset();
    });
    reset.addEventListener("keydown", (event) => {
      event.stopPropagation();
    });
    bar.append(reset);
  }
  return bar;
}

/** O(entries) Stops the loop and input, frees the renderer and every object, and removes what the mount added. */
function teardown(s: Session): void {
  s.loop.stop();
  s.orbit.dispose();
  s.stopDrags?.();
  s.host.removeEventListener("keydown", s.onKey);
  s.renderer.dispose();
  disposeGraph(s.graph);
  s.host.querySelector("[data-space-navigation]")?.remove();
  s.canvas.remove();
  s.live.remove();
  unmarkHost(s.host);
}

/** O(1) The host-facing handle. Each method is a no-op after `dispose`, and `dispose` is idempotent. */
function handleOf(session: Session, stopSizing: () => void): Space3dHandle {
  let disposed = false;
  return {
    select: (ids) => {
      if (!disposed) {
        session.selection = { focused: ids[0], selected: ids[0] };
        highlightOnly(session, ids);
      }
    },
    snapshot: () => ({
      position: orbitPosition(session.orbit.state()),
      target: session.orbit.state().target,
    }),
    frame: (cue, animate) => {
      if (!disposed) frameObjects(session, cue, animate);
    },
    highlight: (ids) => {
      if (!disposed) highlightOnly(session, ids);
    },
    setVisible: (visible) => {
      session.visible = visible;
      if (visible) session.orbit.resume();
      else session.orbit.pause();
      if (visible && !disposed) session.loop.request();
    },
    reset: () => {
      if (!disposed) {
        session.framing = undefined;
        session.orbit.reset();
      }
    },
    update: (scope) => {
      if (disposed) return;
      updateGraph(session.graph, scope);
      refresh(session);
    },
    focus: (ids) => {
      if (!disposed) setHighlight(session, ids);
    },
    resize: (width, height) => {
      if (!disposed) resizeView(session, width, height);
    },
    describe: () => describeSession(session),
    dispose: () => {
      if (disposed) return;
      disposed = true;
      stopSizing();
      teardown(session);
    },
  };
}

/**
 * O(objects + vertices) Mounts a live view of `props` into `host`, with the browser parts supplied by `deps`.
 * Limit and expression errors are thrown before the host is touched.
 */
export function mountWith(
  host: HTMLElement,
  props: Space3dProps,
  options: Space3dOptions,
  deps: MountDeps,
): Space3dHandle {
  const parts = buildParts(host, props, options, deps);
  const session = startSession(host, parts, options, deps);
  const stopSizing = deps.observe(host, (width, height) => {
    resizeView(session, width, height);
  });
  session.loop.request();
  return handleOf(session, stopSizing);
}

/** The mount the engine exports: WebGL, pointer picking, animation frames and a ResizeObserver. */
export function mount(
  host: HTMLElement,
  props: Space3dProps,
  options: Space3dOptions,
): Space3dHandle {
  return mountWith(host, props, options, {
    createRenderer: createWebGLRenderer,
    picker: { pick: pickAt },
    schedule: browserSchedule,
    observe: observeSize,
  });
}
