import { mkdirSync, writeFileSync } from "node:fs";
import { fillTemplate } from "@aporia/core";
import { TEMPLATES } from "../src/catalog/index.js";
import { renderScene, toSvgString } from "../src/index.js";

const spec = fillTemplate(TEMPLATES["riemann-area"], {
  expr: "x^2",
  domain: [0, 1],
  yRange: [0, 1.2],
  checks: [{ at: { x: 1 }, expect: { y: 1 }, tol: 1e-9 }],
});

const { tree, a11yText, degradation, derived } = renderScene(spec, { params: { n: 8 } });
mkdirSync(".tmp", { recursive: true });
writeFileSync(".tmp/riemann.svg", toSvgString(tree));
console.log(a11yText, degradation.rung, derived);
