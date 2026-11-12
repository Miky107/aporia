# Relationship diagram (scenes.structure, layer 1)

When: Relations, causes, arguments or dependencies.

- Nodes carry their text; edges carry their direction.
- A missing edge is a question, not a datum.
- A node may carry a sub line and a tone; edges and transitions may be dashed (missing or proposed) and toned; give x and y to keep an authored arrangement.

Ready in the library (aporia_show scene=<id> shows it with no composing):
- `staged-pipeline`: From source code to a running program, stage by stage

API example (Dependencies of a simplified web request with a database; not a latency diagnosis); accepted as written. Adapt its composition to the current evidence, not just its labels:

```json
{"model":{"kind":"custom","params":{"step":{"init":3}}},"primitives":[{"type":"graph-nodes","id":"web","layout":"layered","step":"$step","nodes":[{"id":"browser","label":"Browser","stage":0},{"id":"dns","label":"Name lookup","stage":1},{"id":"server","label":"Web server","stage":2},{"id":"db","label":"Database","stage":3}],"edges":[{"from":"browser","to":"dns","label":"name","stage":1},{"from":"dns","to":"server","label":"address","stage":2},{"from":"server","to":"db","label":"query","stage":3}]}]}
```

API example (How a parcel travels from the order to the door, with notes on the stages); accepted as written. Adapt its composition to the current evidence, not just its labels:

```json
{"model":{"kind":"custom","params":{"step":{"init":4}}},"primitives":[{"type":"graph-nodes","id":"parcel","layout":"layered","step":"$step","nodes":[{"id":"order","label":"Order placed","stage":0},{"id":"warehouse","label":"Warehouse","stage":1},{"id":"hub","label":"Sorting hub","stage":2},{"id":"van","label":"Delivery van","stage":3},{"id":"door","label":"Your door","stage":4}],"edges":[{"from":"order","to":"warehouse","label":"pick","stage":1},{"from":"warehouse","to":"hub","label":"truck","stage":2},{"from":"hub","to":"van","label":"route","stage":3},{"from":"van","to":"door","label":"drop","stage":4}]},{"type":"callouts","id":"notes","items":[{"n":1,"target":"parcel.warehouse","label":"Packed","sub":"Shelf → box"},{"n":2,"target":"parcel.hub","label":"Sorted","sub":"Barcode → destination"},{"n":3,"target":"parcel.van","label":"Last mile","sub":"Route → recipient"}]}]}
```

Primitives (from the catalog; `?` marks an optional field):
- `graph-nodes` (svg, layer 1, structure): Nodes and edges with automatic layout (or given x/y); selection highlights a node and its neighbors, or one edge; a bound step walks a process stage by stage; a tap on a node or an edge is reported as the reader's selection.
  Props: type, id; edges: [{from, to, dashed?, directed?, id?, label?, reversed?, stage?, …}]; layout: force|layered|circular; nodes: [{id, accept?, label?, stage?, sub?: string ≤60, tone?, x?, y?}] ≤40; selected: string; step: number|string
  Minimal: {"edges":[{"from":"a","to":"b"}],"id":"gr","nodes":[{"id":"a"},{"id":"b"}],"type":"graph-nodes"}
- `tree` (svg, layer 1, structure): Rooted tree: derivations, hierarchies, decision trees.
  Props: type, id; collapsedBelow: integer|string; nodes: [{id, label?, parent?}] ≤80; orientation: vertical|horizontal; root: string
  Minimal: {"id":"t","nodes":[{"id":"S"},{"id":"NP","parent":"S"}],"root":"S","type":"tree"}
- `argument-map` (svg, layer 1, structure): Toulmin-style map: claim, grounds, warrant, rebuttal; its own frame.
  Props: type, id; claim: {id, text}; grounds: [{id, text}]; hidden: [string]; rebuttals: [{id, text, against}]; warrants: [{id, text, links}]
  Minimal: {"claim":{"id":"c","text":"The value comes from the work"},"grounds":[{"id":"g1","text":"…"}],"id":"am","rebuttals":[],"type":"argument-map","warrants":[]}
- `label-readout` (svg, layer 1, annotation): Monospace value in a frame corner, `label = value` for a symbol and `label: value` for a word (or a `format` template), number by locale or text by condition; ≤ 5 per scene. A bare value no control moves, or one that only repeats a control's param, is dropped unless it has a unit, format or chip.
  Props: type, id; chip: boolean; corner: top-left|top-right|bottom-left|bottom-right; format: string ≤60; label: string; precision: integer; tone: ink|accent|tension|muted; unit: string; value: string
  Minimal: {"corner":"top-right","id":"sum","label":"sum","type":"label-readout","value":"r.value"}
- `callouts` (svg, layer 1, annotation): Numbered labels in side columns outside the drawing, each with a leader line to a target `<primitive>.<piece>` (or a whole primitive): an illustration's anchor, part or link, a code line or span, a table row, a bar row (`<bar>.<category>`, led to the tip of its bar), a space3d object, a graph's node or edge (`<from>-<to>`), a tree node, a state, a timeline event, an argument-map claim, ground, warrant or rebuttal, a parts-map region, an annotated-text span. Placed left or right automatically, sorted so leaders never cross. An axes or number-line takes an axis mark (`ax.x=2`); a point, segment or vector named whole gets a leader to its dot or middle; an assembly takes its pieces. A `state` may follow the params; states marked `reveal` stay hidden while the question is open. The primitive itself is held back until the answer unless `revealAfter: "never"`, so callouts that only name parts should set it.
  Props: type, id; items: [{n, target, label: string ≤60, reveal?, state?: string ≤160, sub?: string ≤140}] ≤12
- `highlight` (svg, layer 1, annotation): Emphasis on a primitive, node, span or interval; a declarative pointer.
  Props: type, id; interval: [number] ×2; target: string; tone: accent|tension; ttlMs: integer
  Minimal: {"id":"h1","interval":[1,2],"target":"f","type":"highlight"}
