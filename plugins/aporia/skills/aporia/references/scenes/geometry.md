# Geometry (scenes.geometry, layer 1)

When: Shapes, coordinates, mathematical arrays and geometric measures.

- Draw the shape with its real measures.
- A grid takes rows and cols from params, tints cells with cellFill even without axes, names its axes with xTitle and yTitle, and counts rows upward with origin: bottom.

API example (The area of a circle as its radius grows); accepted as written. Adapt its composition to the current evidence, not just its labels:

```json
{"model":{"kind":"custom","params":{"r":{"init":1,"range":[0.5,1.8],"step":0.1}},"derived":{"area":"pi * $r^2"},"checks":[{"invariant":"$area > 0"}]},"primitives":[{"type":"axes","id":"ax","x":{"range":[-3.2,3.2],"label":"x"},"y":{"range":[-2,2],"label":"y"}},{"type":"shape","id":"disc","on":"ax","kind":"circle","center":[0,0],"radius":"$r","fill":true,"tone":"accent"},{"type":"label-readout","id":"area","value":"$area","label":"area","corner":"top-right","revealAfter":"prediction"}],"interaction":[{"kind":"slider","label":"Radius","sets":"r"}],"question":{"text":"If the radius doubles, how many times larger is the area?","expects":{"kind":"value"},"probe":{"readout":"area","param":"r","from":0.8,"to":1.6}}}
```

Primitives (from the catalog; `?` marks an optional field):
- `grid` (svg, layer 1, frame): Discrete lattice frame (cells, pixels, matrices as positions).
  Props: type, id; cellFill: string; cellLabel: string; cols: integer|string; origin: top|bottom; rows: integer|string; tickStart: 0|1; ticks: boolean; tone: accent|tension|muted|ink; xTitle: string ≤40; yTitle: string ≤40
  Minimal: {"cols":8,"id":"g","rows":8,"type":"grid"}
- `shape` (svg, layer 1, mark): Circle or polygon in model coordinates, outlined or faintly filled, optionally labeled, with its area derived.
  Props: type, id; center: [number|string] ×2; fill: boolean; kind: circle|polygon; label: string ≤24; on: string; points: [[number|string] ×2] ≤64; radius: number|string; tone: accent|tension|muted
  Drawn on: axes (on: "<its id>")
  Minimal: {"center":[0,0],"id":"c","kind":"circle","on":"ax","radius":"$r","type":"shape"}
- `segment` (svg, layer 1, mark): Straight segment between two model points; tangent, secant, chord.
  Props: type, id; dashed: boolean; from: object; label: string ≤60; on: string; opacity: number; to: object; tone: ink|accent|tension|muted; width: number
  Drawn on: axes or number-line (on: "<its id>")
  Minimal: {"from":{"x":0,"y":0},"id":"s","on":"ax","to":{"x":1,"y":1},"type":"segment"}
- `vector` (svg, layer 1, mark): Vector with origin and components; the only arrow allowed in the catalog, because it denotes a quantity.
  Props: type, id; components: object; label: string; on: string; origin: object; tone: ink|accent|tension
  Drawn on: axes or number-line (on: "<its id>")
  Minimal: {"components":{"x":"$vx","y":2},"id":"v","on":"ax","origin":{"x":0,"y":0},"type":"vector"}
- `point` (svg, layer 1, mark): A labelled point; draggable only if bound to the single control.
  Props: type, id; anchor: auto|n|ne|e|se|s|sw|w|…; at: object; label: string; offset: {dx?, dy?}; on: string; tone: ink|accent|tension|muted
  Drawn on: axes or grid or number-line (on: "<its id>")
  Minimal: {"at":{"x":1,"y":1},"id":"p","label":"P","on":"ax","type":"point"}
- `axes` (svg, layer 1, frame): 2D Cartesian frame mapping model coordinates to the viewport; owns ticks, labels and units.
  Props: type, id; aspect: auto|equal; grid: boolean; x: {range: [number] ×2, label?, scale?, ticks?: [number] ≤12, unit?}; y: {range: [number] ×2, label?, scale?, ticks?: [number] ≤12, unit?}
  Minimal: {"id":"ax","type":"axes","x":{"label":"x","range":[0,2]},"y":{"label":"f(x)","range":[0,4]}}
- `number-line` (svg, layer 1, frame): One-dimensional frame for points, intervals and vectors on a line.
  Props: type, id; label: string; range: [number] ×2; ticks: number; unit: string
  Minimal: {"id":"nl","range":[-5,5],"type":"number-line"}
- `label-readout` (svg, layer 1, annotation): Monospace value in a frame corner, `label = value` for a symbol and `label: value` for a word (or a `format` template), number by locale or text by condition; ≤ 5 per scene. A bare value no control moves, or one that only repeats a control's param, is dropped unless it has a unit, format or chip.
  Props: type, id; chip: boolean; corner: top-left|top-right|bottom-left|bottom-right; format: string ≤60; label: string; precision: integer; tone: ink|accent|tension|muted; unit: string; value: string
  Minimal: {"corner":"top-right","id":"sum","label":"sum","type":"label-readout","value":"r.value"}
- `callouts` (svg, layer 1, annotation): Numbered labels in side columns outside the drawing, each with a leader line to a target `<primitive>.<piece>` (or a whole primitive): an illustration's anchor, part or link, a code line or span, a table row, a bar row (`<bar>.<category>`, led to the tip of its bar), a space3d object, a graph's node or edge (`<from>-<to>`), a tree node, a state, a timeline event, an argument-map claim, ground, warrant or rebuttal, a parts-map region, an annotated-text span. Placed left or right automatically, sorted so leaders never cross. An axes or number-line takes an axis mark (`ax.x=2`); a point, segment or vector named whole gets a leader to its dot or middle; an assembly takes its pieces. A `state` may follow the params; states marked `reveal` stay hidden while the question is open. The primitive itself is held back until the answer unless `revealAfter: "never"`, so callouts that only name parts should set it.
  Props: type, id; items: [{n, target, label: string ≤60, reveal?, state?: string ≤160, sub?: string ≤140}] ≤12
