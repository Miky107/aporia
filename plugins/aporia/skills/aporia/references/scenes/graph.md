# Coordinate plot (scenes.graph, layer 1)

When: A quantity that changes with another.

- The axis and its units come from the problem.
- Name each curve with its label when the plot has more than one. A straight line between two points is a segment; its label may carry {slope} or {length}.

Ready in the library (aporia_show scene=<id> shows it with no composing):
- `quantity-curve`: Savings growing with compound interest
- `riemann-left`: Left Riemann sum

API example (A cup of coffee cooling down); accepted as written. Adapt its composition to the current evidence, not just its labels:

```json
{"model":{"kind":"function","expr":"20 + 70 * exp(-$k * x)","domain":[0,60],"params":{"k":{"init":0.05,"range":[0.01,0.2],"step":0.01}},"derived":{"later":"20 + 70 * exp(-$k * 30)"},"checks":[{"at":{"x":0},"expect":{"y":90},"tol":0.000001}]},"primitives":[{"type":"axes","id":"ax","x":{"range":[0,60],"label":"time (min)"},"y":{"range":[0,100],"label":"temperature (°C)"}},{"type":"curve","id":"f","of":"model","on":"ax"},{"type":"label-readout","id":"later","value":"$later","label":"after 30 min","unit":"°C","corner":"top-right","revealAfter":"prediction"}],"interaction":[{"kind":"slider","label":"Cooling rate","sets":"k"}],"question":{"text":"If the cup loses heat twice as fast, what happens to its temperature after 30 minutes?","expects":{"kind":"direction"},"probe":{"readout":"later","param":"k","from":0.05,"to":0.1}}}
```

Primitives (from the catalog; `?` marks an optional field):
- `axes` (svg, layer 1, frame): 2D Cartesian frame mapping model coordinates to the viewport; owns ticks, labels and units.
  Props: type, id; aspect: auto|equal; grid: boolean; x: {range: [number] ×2, label?, scale?, ticks?: [number] ≤12, unit?}; y: {range: [number] ×2, label?, scale?, ticks?: [number] ≤12, unit?}
  Minimal: {"id":"ax","type":"axes","x":{"label":"x","range":[0,2]},"y":{"label":"f(x)","range":[0,4]}}
- `curve` (svg, layer 1, mark): Graph of an expression or of the scene model over the frame domain.
  Props: type, id; dashed: boolean; domain: [number | string ≤400] ×2; label: string ≤40; of: string; on: string; samples: integer; tone: ink|accent|tension|muted
  Drawn on: axes (on: "<its id>")
  Minimal: {"id":"f","of":"model","on":"ax","type":"curve"}
- `segment` (svg, layer 1, mark): Straight segment between two model points; tangent, secant, chord.
  Props: type, id; dashed: boolean; from: object; label: string ≤60; on: string; opacity: number; to: object; tone: ink|accent|tension|muted; width: number
  Drawn on: axes or number-line (on: "<its id>")
  Minimal: {"from":{"x":0,"y":0},"id":"s","on":"ax","to":{"x":1,"y":1},"type":"segment"}
- `area` (svg, layer 1, mark): Region under a curve or between two curves, exact or approximated by n slices.
  Props: type, id; above: string; interval: [number|string] ×2; method: exact|left|right|mid|trapezoid; n: integer|string; on: string; tone: accent|tension|muted; under: string
  Drawn on: axes (on: "<its id>")
  Minimal: {"id":"r","method":"left","n":"$n","on":"ax","type":"area","under":"f"}
- `point` (svg, layer 1, mark): A labelled point; draggable only if bound to the single control.
  Props: type, id; anchor: auto|n|ne|e|se|s|sw|w|…; at: object; label: string; offset: {dx?, dy?}; on: string; tone: ink|accent|tension|muted
  Drawn on: axes or grid or number-line (on: "<its id>")
  Minimal: {"at":{"x":1,"y":1},"id":"p","label":"P","on":"ax","type":"point"}
- `bar` (svg, layer 1, mark): Categorical or binned bars; the category names replace the numeric ticks of their axis.
  Props: type, id; data: string|array ≤60; on: string; orient: vertical|horizontal; tone: ink|accent|tension|muted; values: boolean; x: string; y: string
  Drawn on: axes (on: "<its id>")
  Minimal: {"data":"counts","id":"b","on":"ax","type":"bar","x":"label","y":"n"}
- `scatter` (svg, layer 1, mark): Points from observed (x, y) pairs on an axes frame; object points carry a label, hover info and their own tone.
  Props: type, id; on: string; points: array|string ≤500; radius: number|string; tone: ink|accent|tension|muted; where: {key, max?, min?}
  Drawn on: axes (on: "<its id>")
  Minimal: {"id":"sc","on":"ax","points":[[1,2],[2,3.5],[3,3.9]],"tone":"accent","type":"scatter"}
- `label-readout` (svg, layer 1, annotation): Monospace value in a frame corner, `label = value` for a symbol and `label: value` for a word (or a `format` template), number by locale or text by condition; ≤ 5 per scene. A bare value no control moves, or one that only repeats a control's param, is dropped unless it has a unit, format or chip.
  Props: type, id; chip: boolean; corner: top-left|top-right|bottom-left|bottom-right; format: string ≤60; label: string; precision: integer; tone: ink|accent|tension|muted; unit: string; value: string
  Minimal: {"corner":"top-right","id":"sum","label":"sum","type":"label-readout","value":"r.value"}
- `prediction-overlay` (svg, layer 1, annotation): The reader's prediction as a grey dashed ghost against the truth; after the reveal a coral verdict says 'differs' (ADR-029 §9). Drawn after every other primitive.
  Props: type, id; axis: x|y; compareTo: string; kind: direction|value|order|shape; on: string; polyline: [[number] ×2]; value: value
  Drawn on: axes or number-line or table (on: "<its id>")
  Minimal: {"compareTo":"r.value","id":"po","kind":"value","on":"ax","type":"prediction-overlay","value":2.5}
- `highlight` (svg, layer 1, annotation): Emphasis on a primitive, node, span or interval; a declarative pointer.
  Props: type, id; interval: [number] ×2; target: string; tone: accent|tension; ttlMs: integer
  Minimal: {"id":"h1","interval":[1,2],"target":"f","type":"highlight"}
- `callouts` (svg, layer 1, annotation): Numbered labels in side columns outside the drawing, each with a leader line to a target `<primitive>.<piece>` (or a whole primitive): an illustration's anchor, part or link, a code line or span, a table row, a bar row (`<bar>.<category>`, led to the tip of its bar), a space3d object, a graph's node or edge (`<from>-<to>`), a tree node, a state, a timeline event, an argument-map claim, ground, warrant or rebuttal, a parts-map region, an annotated-text span. Placed left or right automatically, sorted so leaders never cross. An axes or number-line takes an axis mark (`ax.x=2`); a point, segment or vector named whole gets a leader to its dot or middle; an assembly takes its pieces. A `state` may follow the params; states marked `reveal` stay hidden while the question is open. The primitive itself is held back until the answer unless `revealAfter: "never"`, so callouts that only name parts should set it.
  Props: type, id; items: [{n, target, label: string ≤60, reveal?, state?: string ≤160, sub?: string ≤140}] ≤12
