const IDENTITIES = [
  "data-control-focus",
  "data-stage-node",
  "data-stage-piece",
  "data-stage-space",
  "data-external",
  "data-part",
  "data-piece",
  "data-span",
  "data-key",
  "data-id",
] as const;
type Identity = readonly [string, string];
/** Capture at publication time, so tabbing away during preparation never steals focus back. */
export function preserveFigureFocus(root: HTMLElement, compatible = true): () => void {
  const active = root.ownerDocument.activeElement;
  if (!compatible || !active || !root.contains(active)) return () => {};
  const path: Identity[] = [];
  let current: Element | null = active;
  while (current && current !== root) {
    const attr = IDENTITIES.find((name) => current?.hasAttribute(name));
    if (attr) path.push([attr, current.getAttribute(attr) ?? ""]);
    current = current.parentElement;
  }
  return () => {
    if (active.isConnected) return;
    for (let i = 0; i < path.length; i += 1) {
      const identity = path[i];
      if (!identity) continue;
      const candidate = Array.from(root.querySelectorAll(`[${identity[0]}]`)).find(
        (node) => matchesPath(node, path.slice(i)) && canFocus(node),
      );
      if (!candidate) continue;
      for (const details of ancestors(candidate).filter((node) => node.tagName === "DETAILS"))
        (details as HTMLDetailsElement).open = true;
      (candidate as HTMLElement).focus({ preventScroll: true });
      return;
    }
  };
}
function matchesPath(node: Element, path: readonly Identity[]): boolean {
  let current: Element | null = node;
  for (const [attr, value] of path) {
    while (current && current.getAttribute(attr) !== value) current = current.parentElement;
    if (!current) return false;
  }
  return true;
}
function ancestors(node: Element): Element[] {
  const result: Element[] = [];
  for (let current: Element | null = node; current; current = current.parentElement)
    result.push(current);
  return result;
}
function canFocus(node: Element): boolean {
  return (
    typeof (node as HTMLElement).focus === "function" &&
    !ancestors(node).some(
      (parent) =>
        parent.hasAttribute("hidden") ||
        parent.hasAttribute("inert") ||
        parent.getAttribute("aria-hidden") === "true",
    ) &&
    !node.matches(":disabled") &&
    (node.hasAttribute("tabindex") ||
      ["INPUT", "BUTTON", "SELECT", "SUMMARY"].includes(node.tagName))
  );
}
