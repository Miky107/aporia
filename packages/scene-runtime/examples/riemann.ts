import { mkdirSync, writeFileSync } from "node:fs";
import { riemannSpec } from "../src/__fixtures__/specs.js";
import { renderScene, toSvgString } from "../src/index.js";

const { tree, a11yText, degradation, derived } = renderScene(riemannSpec("x^2", [0, 1], 1.2), { params: { n: 8 } });
mkdirSync(".tmp", { recursive: true });
writeFileSync(".tmp/riemann.svg", toSvgString(tree));
console.log(a11yText, degradation.rung, derived);
