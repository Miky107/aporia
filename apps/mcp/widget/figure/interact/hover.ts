/** Hover follows the nearest semantic mark, never a whole illustration's concatenated text. */
const TARGET = "[data-readout],[data-part],[data-piece],[data-span],[data-key],[data-id]";
const HOVER_MS = 180;

function bind(host: HTMLElement, handlers: Record<string, EventListener>): () => void {
  for (const [name, fn] of Object.entries(handlers)) host.addEventListener(name, fn);
  return () => {
    for (const [name, fn] of Object.entries(handlers)) host.removeEventListener(name, fn);
  };
}

/** Pointer dwell is cancellable; keyboard focus is immediate and Escape dismisses without changing selection. */
export function bindHover(
  host: HTMLElement,
  allowed: () => boolean,
  show: (node: Element) => void,
  hide: () => void,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let current: Element | null = null;
  const clear = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  const leave = () => {
    clear();
    current = null;
    hide();
  };
  const enter = (e: Event) => {
    if (e.type === "pointerover" && (e as PointerEvent).pointerType !== "mouse") return;
    const node = e.target instanceof Element ? e.target.closest(TARGET) : null;
    if (!allowed() || !node || !host.contains(node)) {
      leave();
      return;
    }
    if (node === current) {
      if (e.type === "focusin") {
        clear();
        show(node);
      }
      return;
    }
    leave();
    current = node;
    if (e.type === "focusin") show(node);
    else
      timer = setTimeout(() => {
        if (allowed() && node.isConnected) show(node);
      }, HOVER_MS);
  };
  const out = (e: Event) => {
    const next = (e as PointerEvent).relatedTarget;
    if (current && next instanceof Node && current.contains(next)) return;
    leave();
  };
  const key = (e: Event) => {
    if ((e as KeyboardEvent).key === "Escape") leave();
  };
  const unbind = bind(host, {
    pointerover: enter,
    pointerout: out,
    pointerleave: leave,
    focusin: enter,
    focusout: leave,
    keydown: key,
  });
  return () => {
    leave();
    unbind();
  };
}
