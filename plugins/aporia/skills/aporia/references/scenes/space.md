# 3D (scenes.space, layer 1)

When: An object in space: a molecule, a part, a structure.

- One view by default; choose a camera exposing the mechanism and check narrow screens.
- Plan silhouette, purposeful parts, contacts/pivots, material hierarchy and occlusion before writing geometry. A few boxes are a schematic, not detailed anatomy.
- Use groups and shared coordinates for connected moving parts; all geometry/readouts follow the same parameters.
- For progressive framing, read aporia_guide motion: presentation.states can frame transformed object bounds without creating teaching controls.
- Enable pick and name selectable parts. Orbit is inspection, not a mechanism; add a meaningful model control when the explanation needs change.
- Inspect the real WebGL widget, its controls and alternate camera angles. aporia_preview cannot capture external engines.

Ready in the library (aporia_show scene=<id> shows it with no composing):
- `water-molecule`: Water molecule in three dimensions

API example (A carbon dioxide molecule); accepted as written. Adapt its composition to the current evidence, not just its labels:

```json
{"primitives":[{"type":"space3d","id":"co2","axes":false,"grid":false,"pick":true,"camera":{"fov":40,"orbit":true,"position":[0,2,5],"target":[0,0,0]},"objects":[{"id":"c","shape":"sphere","radius":0.5,"position":[0,0,0],"material":"ink","label":"C"},{"id":"o1","shape":"sphere","radius":0.45,"position":[1.2,0,0],"material":"accent","label":"O"},{"id":"o2","shape":"sphere","radius":0.45,"position":[-1.2,0,0],"material":"accent","label":"O"}]}]}
```

Primitives (from the catalog; `?` marks an optional field):
- `space3d` (3d, layer 1, structure): A 3D space with an orbit camera and objects (box, sphere, cylinder, cone, torus, plane, arrow, line, points, tube, extrude, lathe, surface z=f(x,y), parametric r(t), molecule, label, group). Every number may be an expression of the params. scene-runtime draws nothing for it: it reserves the region and hands the widget resolved props; without WebGL it degrades to an isometric sketch, then to a table of objects. Clicking an object is a select with its id.
  Props: type, id; axes: boolean; camera: {fov?, orbit?, position?: [number|string] ×3, target?: [number|string] ×3}; caption: string ≤140; grid: boolean; objects: [{id, shape, atoms?: [{el, pos: [number|string] ×3}] ≤120, bonds?: [[integer] ≤3] ≤200, children?: [object] ≤400, depth?, from?: [number|string] ×3, height?, …}] ≤400; pick: boolean
- `label-readout` (svg, layer 1, annotation): Monospace value in a frame corner, `label = value` for a symbol and `label: value` for a word (or a `format` template), number by locale or text by condition; ≤ 5 per scene. A bare value no control moves, or one that only repeats a control's param, is dropped unless it has a unit, format or chip.
  Props: type, id; chip: boolean; corner: top-left|top-right|bottom-left|bottom-right; format: string ≤60; label: string; precision: integer; tone: ink|accent|tension|muted; unit: string; value: string
  Minimal: {"corner":"top-right","id":"sum","label":"sum","type":"label-readout","value":"r.value"}
- `callouts` (svg, layer 1, annotation): Numbered labels in side columns outside the drawing, each with a leader line to a target `<primitive>.<piece>` (or a whole primitive): an illustration's anchor, part or link, a code line or span, a table row, a bar row (`<bar>.<category>`, led to the tip of its bar), a space3d object, a graph's node or edge (`<from>-<to>`), a tree node, a state, a timeline event, an argument-map claim, ground, warrant or rebuttal, a parts-map region, an annotated-text span. Placed left or right automatically, sorted so leaders never cross. An axes or number-line takes an axis mark (`ax.x=2`); a point, segment or vector named whole gets a leader to its dot or middle; an assembly takes its pieces. A `state` may follow the params; states marked `reveal` stay hidden while the question is open. The primitive itself is held back until the answer unless `revealAfter: "never"`, so callouts that only name parts should set it.
  Props: type, id; items: [{n, target, label: string ≤60, reveal?, state?: string ≤160, sub?: string ≤140}] ≤12
