import { openSession, type FigureSession, type SessionOptions } from "./session.js";
import { shownParams, shownFocus } from "./shown.js";
import { recoverSessionHeight } from "./view/fit-session.js";
export interface PreparedSession {
  readonly session: FigureSession;
  commit(host: HTMLElement, layer: HTMLElement): void;
  readonly activate?: () => void;
  readonly dispose: () => void;
}
interface Preparation {
  active: boolean;
  height?: number;
  reason?: string;
}
/** Load and draw in an inert container while the old figure remains visible and usable. */
export async function prepareSession(
  options: SessionOptions,
  open = openSession,
): Promise<PreparedSession> {
  options.signal?.throwIfAborted();
  const wrapper = options.host.ownerDocument.createElement("div"),
    host = wrapper.ownerDocument.createElement("div"),
    layer = wrapper.ownerDocument.createElement("div"),
    state: Preparation = { active: false };
  wrapper.inert = true;
  wrapper.setAttribute("aria-hidden", "true");
  wrapper.style.cssText = `position:fixed;left:-100000px;top:0;visibility:hidden;width:${String(options.width)}px;height:${String(options.height)}px;pointer-events:none`;
  host.className = "svg-host";
  layer.className = "externals";
  wrapper.append(host, layer);
  options.host.ownerDocument.body.append(wrapper);
  const abort = (): void => {
    wrapper.remove();
  };
  options.signal?.addEventListener("abort", abort, { once: true });
  let session: FigureSession | undefined;
  try {
    session = await open(preparingOptions(options, { host, layer }, state));
    options.signal?.throwIfAborted();
    const fitted = recoverSessionHeight(session, {
      width: options.width,
      height: options.height,
      ...(options.maxHeight === undefined ? {} : { maxHeight: options.maxHeight }),
      spec: options.meta.spec,
    });
    wrapper.style.height = `${String(fitted)}px`;
    assertPrepared(session, state, options.allowDegrade === true);
    return preparedSession({ session, wrapper, layer, state, options });
  } catch (error) {
    session?.dispose();
    wrapper.remove();
    throw error;
  } finally {
    options.signal?.removeEventListener("abort", abort);
  }
}
function preparingOptions(
  options: SessionOptions,
  slots: { host: HTMLElement; layer: HTMLElement },
  state: Preparation,
): SessionOptions {
  return {
    ...options,
    ...slots,
    onViewAvailability: () => {
      if (state.active) options.onViewAvailability?.();
    },
    onChange: () => {
      if (state.active) options.onChange();
    },
    onParamInput: (name, value) => {
      if (state.active) options.onParamInput?.(name, value);
    },
    onParamSettle: (name, value) => {
      if (state.active) options.onParamSettle?.(name, value);
    },
    onSelect: (id) => {
      if (state.active) options.onSelect(id);
    },
    onView: (id, pose) => {
      if (state.active) options.onView?.(id, pose);
    },
    onHeight: (height) => {
      state.height = height;
      if (state.active) options.onHeight?.(height);
    },
    onDegrade: (reason) => {
      state.reason = reason;
      if (state.active) options.onDegrade(reason);
    },
  };
}
function preparedSession(input: {
  session: FigureSession;
  wrapper: HTMLElement;
  layer: HTMLElement;
  state: Preparation;
  options: SessionOptions;
}): PreparedSession {
  const { session, wrapper, layer, state, options } = input;
  return {
    session,
    commit: (host, target) => {
      if (!options.allowDegrade) {
        const degradation = session.scene.instance.degradation;
        const reason =
          state.reason ??
          (degradation.rung === "none" ? undefined : degradation.reasons.join("; "));
        if (reason !== undefined) throw new Error(reason);
      }
      swapScene(session, { host, target, layer });
      wrapper.remove();
    },
    activate: () => {
      state.active = true;
      if (state.height !== undefined) options.onHeight?.(state.height);
      if (state.reason) options.onDegrade(state.reason);
    },
    dispose: () => {
      state.active = false;
      session.dispose();
      wrapper.remove();
    },
  };
}
function swapScene(
  session: FigureSession,
  slots: { host: HTMLElement; target: HTMLElement; layer: HTMLElement },
): void {
  const old = Array.from(slots.host.childNodes),
    previous = Array.from(slots.target.childNodes);
  try {
    if (session.scene.adopt) session.scene.adopt(slots.host);
    else slots.host.replaceChildren(session.scene.root);
    slots.target.replaceChildren(...Array.from(slots.layer.childNodes));
  } catch (error) {
    slots.host.replaceChildren(...old);
    slots.target.replaceChildren(...previous);
    throw error;
  }
}
/** Apply newer same-version metadata before making the prepared drawing visible. */
export function prepareLatest(
  session: FigureSession,
  options: Pick<SessionOptions, "meta" | "phase" | "width" | "height"> & {
    readerParams?: Readonly<Record<string, number>>;
  },
): void {
  session.reveal(options.phase);
  session.setParams(shownParams(options.meta, session.scene.instance.params));
  if (options.readerParams) session.setParams(options.readerParams);
  session.present?.(options.meta.presentation, false);
  session.focus(shownFocus(options.meta));
  if (options.meta.view) session.restoreView?.(options.meta.view);
  session.resize(options.width, options.height);
}

function assertPrepared(session: FigureSession, state: Preparation, allowDegrade: boolean): void {
  const degradation = session.scene.instance.degradation;
  if (degradation.rung !== "none") state.reason ??= degradation.reasons.join("; ");
  if (state.reason && !allowDegrade) throw new Error(state.reason);
}
