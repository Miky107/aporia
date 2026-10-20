import type { SchemaNode } from "./types.js";

type Chain = readonly [keyof SchemaNode, (value: never) => string];

const STRING_FORMATS: Readonly<Record<string, string>> = {
  uuid: "z.uuid()",
  "date-time": "z.iso.datetime({ offset: true })",
  date: "z.iso.date()",
  uri: "z.url()",
  email: "z.email()",
};

const STRING_CHAINS: readonly Chain[] = [
  ["minLength", (n: number) => `.min(${String(n)})`],
  ["maxLength", (n: number) => `.max(${String(n)})`],
  ["pattern", (p: string) => `.regex(new RegExp(${JSON.stringify(p)}))`],
];

const NUMBER_CHAINS: readonly Chain[] = [
  ["minimum", (n: number) => `.min(${String(n)})`],
  ["maximum", (n: number) => `.max(${String(n)})`],
  ["exclusiveMinimum", (n: number) => `.gt(${String(n)})`],
  ["exclusiveMaximum", (n: number) => `.lt(${String(n)})`],
];

const ARRAY_CHAINS: readonly Chain[] = [
  ["minItems", (n: number) => `.min(${String(n)})`],
  ["maxItems", (n: number) => `.max(${String(n)})`],
];

function applyChains(node: SchemaNode, base: string, chains: readonly Chain[]): string {
  return chains.reduce((code, [key, render]) => {
    const value = node[key];
    return value === undefined ? code : code + (render as (v: unknown) => string)(value);
  }, base);
}

export function stringCode(node: SchemaNode): string {
  const base = (node.format !== undefined ? STRING_FORMATS[node.format] : undefined) ?? "z.string()";
  return applyChains(node, base, STRING_CHAINS);
}

export function numberCode(node: SchemaNode, integer: boolean): string {
  return applyChains(node, integer ? "z.number().int()" : "z.number()", NUMBER_CHAINS);
}

export function arrayCode(node: SchemaNode, items: string): string {
  return applyChains(node, `z.array(${items})`, ARRAY_CHAINS);
}
