import { PACKAGED_FONT_FILES } from "./font-data.js";
import "@mathjax/src/js/input/tex/ams/AmsConfiguration.js";
import "@mathjax/src/js/input/tex/html/HtmlConfiguration.js";
import { mathjax } from "@mathjax/src/js/mathjax.js";
import { TeX } from "@mathjax/src/js/input/tex.js";
import { SVG } from "@mathjax/src/js/output/svg.js";
import { liteAdaptor } from "@mathjax/src/js/adaptors/liteAdaptor.js";
import { RegisterHTMLHandler } from "@mathjax/src/js/handlers/html.js";
import { MathJaxNewcmFont } from "@mathjax/mathjax-newcm-font/js/svg.js";
import type { MathDocument } from "@mathjax/src/js/core/MathDocument.js";
import type { LiteElement } from "@mathjax/src/js/adaptors/lite/Element.js";
import type { LiteText } from "@mathjax/src/js/adaptors/lite/Text.js";
import type { LiteDocument } from "@mathjax/src/js/adaptors/lite/Document.js";
import { h, type VNode, type VChild } from "@aporia/scene-runtime/vdom";
import { mathGeometry, type MathGeometry } from "./geometry.js";

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);
const input = new TeX({ packages: ["base", "ams", "html"], maxBuffer: 24000, maxMacros: 1000 });
// Every dynamic table is statically imported above. This loader performs no I/O.
mathjax.asyncLoad = (name: string): void => {
  if (!PACKAGED_FONT_FILES.has(name.split("/").at(-1) ?? ""))
    throw new Error(`unpackaged mathematical resource: ${name}`);
};
mathjax.asyncIsSynchronous = true;
const output = new SVG({ fontCache: "none", fontData: MathJaxNewcmFont });
output.font.loadDynamicFilesSync();
const document = mathjax.document("", { InputJax: input, OutputJax: output }) as MathDocument<
  LiteElement,
  LiteText,
  LiteDocument
>;

function tree(node: LiteElement | LiteText): VChild {
  if (adaptor.kind(node) === "#text") return adaptor.value(node);
  const el = node as LiteElement;
  const attrs = Object.fromEntries(
    adaptor.allAttributes(el).map(({ name, value }) => [name, value]),
  );
  const children = adaptor.childNodes(el).map(tree);
  if ((attrs["id"] ?? "").startsWith("aporia-part-")) {
    const part = (attrs["id"] ?? "").slice(12);
    delete attrs["id"];
    return h("g", { "data-math-part": part, "data-key": part }, [
      h(adaptor.kind(el), attrs, children),
    ]);
  }
  return h(adaptor.kind(el), attrs, children);
}
export function renderMath(
  source: string,
): { tree: VNode; width: number; height: number; svg: string } & MathGeometry {
  const node = document.convert(source, { display: true }) as LiteElement;
  const svg = adaptor.tags(node, "svg")[0];
  if (
    !svg ||
    adaptor.tags(svg, "merror").length ||
    adaptor.outerHTML(svg).includes('data-mml-node="merror"')
  )
    throw new Error("invalid mathematical expression");
  const view = String(adaptor.getAttribute(svg, "viewBox")).split(/\s+/).map(Number);
  if (view.length !== 4 || view.some((v) => !Number.isFinite(v)))
    throw new Error("invalid math geometry");
  const graphic = tree(svg) as VNode;
  return {
    tree: graphic,
    width: (view[2] ?? 0) / 1000,
    height: (view[3] ?? 0) / 1000,
    svg: adaptor.outerHTML(svg),
    ...mathGeometry(graphic),
  };
}
