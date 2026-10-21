import type {
  MaterialOutline,
  MaterialOutlineNode,
  MaterialOutliner,
} from "../../ports/materials.js";

/** Longest summary the heading outliner returns. Matches the `summary` maxLength of material-outline.schema.yaml. */
export const SUMMARY_MAX_CHARS = 800;

/** Headings arrive as markdown-style lines (`## Title`), so the depth survives the flat string list of the port. */
const HEADING_PATTERN = /^(#{1,6})(?:\s+(.*))?$/u;

interface MutableNode {
  readonly title: string;
  readonly children: MutableNode[];
}

/**
 * Deterministic fallback outliner: the outline is the heading tree, the summary is the first paragraph that is not a
 * heading. No model is called, so it never fails and needs no key.
 */
export function createHeadingOutliner(): MaterialOutliner {
  return {
    outline: (input) => Promise.resolve(outlineFromHeadings(input.headings, input.excerpt)),
  };
}

function outlineFromHeadings(headings: readonly string[], excerpt: string): MaterialOutline {
  return { summary: firstParagraph(excerpt), outline: buildTree(headings) };
}

/** Builds the tree from heading depths with a stack: a heading nests under the nearest shallower one. */
function buildTree(headings: readonly string[]): MaterialOutlineNode[] {
  const roots: MutableNode[] = [];
  const stack: { readonly depth: number; readonly node: MutableNode }[] = [];
  for (const line of headings) {
    const { depth, title } = parseHeading(line);
    if (title === "") continue;
    let top = stack.at(-1);
    while (top !== undefined && top.depth >= depth) {
      stack.pop();
      top = stack.at(-1);
    }
    const node: MutableNode = { title, children: [] };
    (top?.node.children ?? roots).push(node);
    stack.push({ depth, node });
  }
  return roots;
}

function parseHeading(line: string): { readonly depth: number; readonly title: string } {
  const trimmed = line.trim();
  const match = HEADING_PATTERN.exec(trimmed);
  if (match === null) return { depth: 1, title: trimmed };
  return { depth: match[1]?.length ?? 1, title: (match[2] ?? "").trim() };
}

/** First block of the excerpt that is neither empty nor a heading line, capped at SUMMARY_MAX_CHARS. */
function firstParagraph(excerpt: string): string | null {
  for (const block of excerpt.split(/\n\s*\n/u)) {
    const paragraph = block.trim();
    if (paragraph === "" || HEADING_PATTERN.test(paragraph)) continue;
    return paragraph.slice(0, SUMMARY_MAX_CHARS);
  }
  return null;
}
