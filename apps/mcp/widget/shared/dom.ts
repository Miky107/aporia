// A tiny declarative element builder: views describe elements as data instead of chains of DOM calls.

type Child = Node | string | null | undefined | false;

export interface ElProps {
  readonly class?: string;
  readonly text?: string;
  readonly attrs?: Readonly<Record<string, string | number | boolean | undefined>>;
  readonly on?: Readonly<Partial<Record<keyof HTMLElementEventMap, (e: Event) => void>>>;
}

function setAttrs(node: HTMLElement, attrs: NonNullable<ElProps["attrs"]>): void {
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    node.setAttribute(name, value === true ? "" : String(value));
  }
}

/** Creates `<tag>` with class, text, attributes, listeners and children. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: ElProps = {},
  children: readonly Child[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props.class) node.className = props.class;
  if (props.text !== undefined) node.textContent = props.text;
  if (props.attrs) setAttrs(node, props.attrs);
  for (const [type, fn] of Object.entries(props.on ?? {})) node.addEventListener(type, fn);
  node.append(
    ...children.filter((c): c is Node | string => c !== null && c !== undefined && c !== false),
  );
  return node;
}

/** A button of at least 44 pt (class `btn`), with an accessible name. */
export function button(label: string, onClick: () => void, props: ElProps = {}): HTMLButtonElement {
  return el("button", {
    ...props,
    class: `btn ${props.class ?? ""}`.trim(),
    text: props.text ?? label,
    attrs: { type: "button", ...props.attrs },
    on: { click: onClick, ...props.on },
  });
}

/** Replaces the children of `node`. */
export const mount = (node: Element, ...children: readonly Child[]): void => {
  node.replaceChildren(
    ...children.filter((c): c is Node | string => c !== null && c !== undefined && c !== false),
  );
};
