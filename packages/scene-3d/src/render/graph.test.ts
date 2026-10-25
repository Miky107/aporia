import { Box3, Vector3 } from "three";
import { expect, test } from "vitest";
import { LIGHT_THEME } from "../materials/resolve.js";
import { Space3dLimitError } from "../scene/limits.js";
import { SCOPE, SPEC, walls } from "../test-fixtures.js";
import { createGraph, disposeGraph, updateGraph } from "./graph.js";

test("every object gets a tagged wrapper, and children nest under their parent", () => {
  const graph = createGraph(SPEC, SCOPE, LIGHT_THEME);
  expect(graph.entries).toHaveLength(19);
  expect(graph.pickable).toBe(true);
  expect(graph.byId.get("femur")?.wrapper.userData["space3dId"]).toBe("femur");
  const child = graph.byPath.get("objects[17].children[0]");
  expect(child).toBe(graph.byId.get("child"));
  expect(child?.wrapper.parent).toBe(graph.byId.get("group")?.wrapper);
});
test("retains inherited selection exclusions when parameter-driven descendants update", () => {
  const graph = createGraph(
    {
      pick: true,
      objects: [
        {
          id: "guide",
          shape: "group",
          pick: false,
          children: [{ id: "child", shape: "box", pick: true, position: ["p", 0, 0] }],
        },
      ],
    },
    { p: 0 },
    LIGHT_THEME,
  );
  updateGraph(graph, { p: 2 });
  const child = graph.byId.get("child");
  expect(child?.node.pick).toBe(false);
  expect(child?.wrapper.userData["space3dPick"]).toBe(false);
  expect(child?.wrapper.matrix.elements[12]).toBe(2);
  disposeGraph(graph);
});

test("a duplicate id does not shadow the first object with that id", () => {
  const graph = createGraph(
    {
      objects: [
        { id: "dup", shape: "box" },
        { id: "dup", shape: "sphere" },
      ],
    },
    {},
    LIGHT_THEME,
  );
  expect(graph.entries).toHaveLength(2);
  expect(graph.byId.get("dup")?.node.shape).toBe("box");
});

test("an update re-resolves only the objects that read a changed name", () => {
  const graph = createGraph(SPEC, SCOPE, LIGHT_THEME);
  const ball = graph.byId.get("ball")?.node;
  const tibia = graph.byId.get("tibia");
  if (!tibia) throw new Error("no tibia");
  const before = tibia.wrapper.matrix.clone();
  updateGraph(graph, { ...SCOPE, flexion: 0 });
  expect(graph.byId.get("ball")?.node).toBe(ball);
  expect(graph.byId.get("tibia")?.node.transform.rotation[2]).toBeCloseTo(0);
  expect(tibia.wrapper.matrix.equals(before)).toBe(false);
  expect(graph.scope.flexion).toBe(0);
});

test("a geometry change retains compatible content and updates its sampled geometry", () => {
  const graph = createGraph(SPEC, SCOPE, LIGHT_THEME);
  const arrow = graph.byId.get("f");
  const before = arrow?.content;
  if (!before) throw new Error("Missing arrow");
  const initialHeight = new Box3().setFromObject(before).getSize(new Vector3()).y;
  updateGraph(graph, { ...SCOPE, force: 5 });
  expect(arrow.content).toBe(before);
  expect(new Box3().setFromObject(before).getSize(new Vector3()).y).toBeGreaterThan(initialHeight);
  disposeGraph(graph);
});

test("a frame over the object or vertex limit is refused when it is built", () => {
  expect(() => createGraph(walls(4), {}, LIGHT_THEME)).toThrow(Space3dLimitError);
});

test("disposing the graph empties the root and frees its objects", () => {
  const graph = createGraph(SPEC, SCOPE, LIGHT_THEME);
  disposeGraph(graph);
  expect(graph.root.children).toHaveLength(0);
});
