/** Observe only font-bearing ancestors, never every animated canvas/SVG mutation. */
export function fontObserver(
  host: HTMLElement,
  changed: () => void,
): { sync(): void; dispose(): void } {
  const Constructor = host.ownerDocument.defaultView?.MutationObserver;
  const observer = Constructor ? new Constructor(changed) : undefined;
  let previous: Element[] = [];
  return {
    sync: () => {
      const ancestors: Element[] = [];
      for (let node: Element | null = host; node; node = node.parentElement) ancestors.push(node);
      if (
        ancestors.length === previous.length &&
        ancestors.every((node, i) => node === previous[i])
      )
        return;
      previous = ancestors;
      observer?.disconnect();
      for (const node of ancestors)
        observer?.observe(node, {
          attributes: true,
          attributeFilter: ["style", "class", "dir", "lang"],
        });
    },
    dispose: () => {
      observer?.disconnect();
      previous = [];
    },
  };
}
