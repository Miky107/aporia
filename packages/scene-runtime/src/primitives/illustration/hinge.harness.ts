/** A door hinge: the leaf turns by `$angle` about the pin and a closer spring rides frame and leaf. */
export const HINGE = {
  type: "illustration",
  id: "hinge",
  viewBox: [400, 300],
  caption: "Door hinge seen from above. Approximate sketch.",
  parts: [
    {
      id: "frame",
      el: "rect",
      x: 20,
      y: 120,
      width: 60,
      height: 40,
      material: "wood",
      label: "Frame",
    },
    { id: "pin", el: "circle", cx: 90, cy: 140, r: 9, material: "steel", label: "Pin" },
    {
      id: "leaf",
      el: "group",
      ghost: true,
      transform: { rotate: "-$angle", about: [90, 140] },
      children: [
        {
          id: "door",
          el: "rect",
          x: 95,
          y: 132,
          width: 260,
          height: 16,
          material: "wood",
          label: "Leaf",
        },
        { id: "handle", el: "circle", cx: 330, cy: 140, r: 6, material: "metal", label: "Handle" },
      ],
    },
    {
      id: "stop",
      el: "rect",
      x: 20,
      y: 200,
      width: 30,
      height: 10,
      material: "rubber",
      reveal: true,
    },
  ],
  anchors: [
    { id: "closer_a", part: "frame", at: [40, 125] },
    { id: "closer_b", part: "door", at: [180, 134] },
  ],
  links: [
    {
      id: "closer",
      from: "closer_a",
      to: "closer_b",
      material: "steel",
      width: 4,
      spring: true,
      tone: "$angle > 60 ? 'tension' : 'steel'",
    },
  ],
};

/** A scene of the given primitives over one `angle` param that starts at 0. */
export const hingeScene = (...primitives: Record<string, unknown>[]): Record<string, unknown> => ({
  version: "2",
  model: {
    kind: "custom",
    params: { angle: { init: 0, range: [0, 90], step: 1 } },
    checks: [{ invariant: "$angle >= 0" }],
  },
  primitives,
});
