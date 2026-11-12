# Simulation (scenes.simulation, layer 1)

When: A process that unfolds over time; with `play` it visibly advances.

- Play must evolve the modeled state, not just move a highlight. Expose the inputs needed to investigate that state.
- Use a sandbox when the native primitives cannot express the actual dynamics.

API example (A ball thrown straight up); accepted as written. Adapt its composition to the current evidence, not just its labels:

```json
{"model":{"kind":"simulation","expr":"12 * x - 4.9 * x^2","domain":[0,2.4],"params":{"t":{"init":0,"range":[0,2.4],"step":0.05}},"simulation":{"state":{"y":0,"v":12},"step":{"y":"v","v":"-9.8"},"integrator":"rk4","dt":0.01,"horizon":2.4,"observe":["y","v"]},"checks":[{"at":{"x":0},"expect":{"y":0},"tol":1e-9}]},"primitives":[{"type":"axes","id":"ax","x":{"range":[0,2.4],"label":"time (s)"},"y":{"range":[0,8],"label":"height (m)"}},{"type":"curve","id":"f","of":"model","on":"ax"},{"type":"label-readout","id":"speed","value":"sim.v","label":"speed","unit":"m/s","corner":"top-right"}],"interaction":[{"kind":"play","label":"Time","sets":"t"}]}
```

Primitives (from the catalog; `?` marks an optional field):
- `axes` (svg, layer 1, frame): 2D Cartesian frame mapping model coordinates to the viewport; owns ticks, labels and units.
  Props: type, id; aspect: auto|equal; grid: boolean; x: {range: [number] ×2, label?, scale?, ticks?: [number] ≤12, unit?}; y: {range: [number] ×2, label?, scale?, ticks?: [number] ≤12, unit?}
  Minimal: {"id":"ax","type":"axes","x":{"label":"x","range":[0,2]},"y":{"label":"f(x)","range":[0,4]}}
- `curve` (svg, layer 1, mark): Graph of an expression or of the scene model over the frame domain.
  Props: type, id; dashed: boolean; domain: [number | string ≤400] ×2; label: string ≤40; of: string; on: string; samples: integer; tone: ink|accent|tension|muted
  Drawn on: axes (on: "<its id>")
  Minimal: {"id":"f","of":"model","on":"ax","type":"curve"}
- `point` (svg, layer 1, mark): A labelled point; draggable only if bound to the single control.
  Props: type, id; anchor: auto|n|ne|e|se|s|sw|w|…; at: object; label: string; offset: {dx?, dy?}; on: string; tone: ink|accent|tension|muted
  Drawn on: axes or grid or number-line (on: "<its id>")
  Minimal: {"at":{"x":1,"y":1},"id":"p","label":"P","on":"ax","type":"point"}
- `vector` (svg, layer 1, mark): Vector with origin and components; the only arrow allowed in the catalog, because it denotes a quantity.
  Props: type, id; components: object; label: string; on: string; origin: object; tone: ink|accent|tension
  Drawn on: axes or number-line (on: "<its id>")
  Minimal: {"components":{"x":"$vx","y":2},"id":"v","on":"ax","origin":{"x":0,"y":0},"type":"vector"}
- `particle-flow` (svg, layer 1, mark): Seeded particles advected by a vector field over the plot; under reduced motion they stay static at their seeded positions.
  Props: type, id; count: integer|string; field: rotation|uniform; on: string; seed: integer; strength: number|string; tone: accent|tension|muted
  Drawn on: axes (on: "<its id>")
  Minimal: {"count":200,"field":"rotation","id":"pf","on":"ax","seed":1,"type":"particle-flow"}
- `state-machine` (svg, layer 1, structure): States, transitions and the current state; stepping follows the model's transition table.
  Props: type, id; current: string; input: string; states: [{id, accepting?, label?}]; transitions: [{from, to, on, dashed?, match?, tone?}]
  Minimal: {"current":"q0","id":"sm","states":[{"id":"q0"},{"accepting":true,"id":"q1"}],"transitions":[{"from":"q0","on":"a","to":"q1"}],"type":"state-machine"}
- `label-readout` (svg, layer 1, annotation): Monospace value in a frame corner, `label = value` for a symbol and `label: value` for a word (or a `format` template), number by locale or text by condition; ≤ 5 per scene. A bare value no control moves, or one that only repeats a control's param, is dropped unless it has a unit, format or chip.
  Props: type, id; chip: boolean; corner: top-left|top-right|bottom-left|bottom-right; format: string ≤60; label: string; precision: integer; tone: ink|accent|tension|muted; unit: string; value: string
  Minimal: {"corner":"top-right","id":"sum","label":"sum","type":"label-readout","value":"r.value"}
