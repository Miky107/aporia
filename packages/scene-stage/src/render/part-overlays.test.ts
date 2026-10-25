import { expect, it } from "vitest";
import { compileStage, resolveStage, type StageContext } from "../index.js";
import { prepareStage } from "../prepare.js";
import { partOverlays } from "./part-overlays.js";
import { toSvgString } from "@aporia/scene-runtime";
import { mathParts } from "./math-parts.js";
it("uses current measured part geometry for highlighting and suppresses hidden terms", async () => {
  const stage = compileStage({
    nodes: [{ id: "f", kind: "math", tex: "{{a}}+{{b}}", parts: { a: "2", b: "3" }, fontSize: 30 }],
  });
  const prepared = await prepareStage(stage),
    context: StageContext = {
      width: 640,
      height: 300,
      params: {},
      locale: "en",
      prepared,
      theme: {
        ink: "#111111",
        muted: "#888888",
        accent: "#3388bb",
        tension: "#cc7755",
        background: "#ffffff",
      },
      highlight: ["f.a"],
      pose: { "f.a": { x: 100 } },
    };
  const [node] = resolveStage(stage, context);
  if (!node) throw new Error("Missing formula");
  const [overlay] = partOverlays(node, context);
  expect(Number(overlay?.attrs["x"])).toBeGreaterThan(90);
  expect(overlay?.attrs["aria-hidden"]).toBe("true");
  const hidden = { ...context, pose: { "f.a": { visible: 0 } } };
  expect(partOverlays(node, hidden)).toEqual([]);
  const graphic = prepared.math["f"];
  if (!graphic) throw new Error("Missing mathematical geometry");
  expect(toSvgString(mathParts(graphic.tree, "f", hidden.pose, { graphic, size: 30 }))).toContain(
    'display="none"',
  );
  expect(
    partOverlays(node, { ...context, highlight: [], pose: { "f.b": { emphasis: 0.5 } } }),
  ).toHaveLength(1);
});
