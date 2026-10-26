/** Generic mixed-content layout: four dependency levels and a short source excerpt. */
export const contentDiagram = {
  version: "2",
  model: { kind: "custom", domain: [0, 1], checks: [] },
  primitives: [
    {
      type: "graph-nodes",
      id: "graph",
      nodes: [
        { id: "a", label: "Input A", sub: "An initial fact", x: 0.24, y: 0.08 },
        { id: "b", label: "Input B", sub: "Another initial fact", x: 0.76, y: 0.08 },
        { id: "c", label: "Combine inputs", sub: "A changed fact", x: 0.5, y: 0.36 },
        { id: "d", label: "Check result", sub: "Apply the next rule", x: 0.5, y: 0.64 },
        { id: "e", label: "Output", sub: "Read the final fact", x: 0.5, y: 0.91 },
      ],
      edges: [
        { from: "a", to: "c" },
        { from: "b", to: "c" },
        { from: "c", to: "d" },
        { from: "d", to: "e" },
      ],
    },
    {
      type: "code",
      id: "source",
      title: "Source excerpt",
      text: "pending = inputs\nwhile pending:\n    item = pending.pop()\n    result = process(item)\n    if result.changed:\n        pending.add(result.users)\nreturn result",
    },
  ],
  layout: {
    arrange: "column",
    regions: [
      { id: "diagram", primitives: ["graph"] },
      { id: "excerpt", primitives: ["source"] },
    ],
  },
};
