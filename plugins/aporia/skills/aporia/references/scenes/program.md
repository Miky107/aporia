# Code and program state (scenes.program, layer 1)

When: A program's execution, analysis or transformation that must be followed.

- Show the relevant source with concrete inputs, state and output when execution is the question. Distinguish a real run from a generated trace or illustrative transformed IR.
- Code is for inspecting a program, not a container for narrative, tables of costs or a diagram written in prose. When the question changes to quantities or connections, change or link the representation rather than keeping code by inertia.
- For an analysis, link source objects to the input facts, deduction and changed facts. For a transformation, link corresponding source and result objects. A listing beside a completed classification table shows the answer, not how it was obtained; read composition for linked views.

Ready in the library (aporia_show scene=<id> shows it with no composing):
- `code-search`: Binary search: the midpoint

API example (The average of a list); accepted as written. Adapt its composition to the current evidence, not just its labels:

```json
{"model":{"kind":"custom","params":{"step":{"init":2,"range":[1,5],"step":1}}},"primitives":[{"type":"code","id":"avg","lang":"python","title":"average.py","text":"def average(xs):\n    total = 0\n    for x in xs:\n        total += x\n    return total / len(xs)","spans":[{"id":"loop","line":3},{"id":"divide","line":5,"label":"Division"}],"focus":["$step"]},{"type":"callouts","id":"notes","items":[{"n":1,"target":"avg.loop","label":"Visits every item"},{"n":2,"target":"avg.divide","label":"Fails on an empty list"}]}],"interaction":[{"kind":"stepper","label":"Line","sets":"step"}],"question":{"text":"What happens when xs is an empty list?","expects":{"kind":"choice_free"}}}
```

Primitives (from the catalog; `?` marks an optional field):
- `code` (svg, layer 1, structure): A program shown as numbered lines with lightweight syntax colouring; spans (a line, or a column range of it) can be selected, predicted on and targeted by callouts; focus lights lines, dim fades them. Prefer it to annotated-text when the thing to understand is a program.
  Props: type, id; dim: [integer|string] ≤200; focus: [integer|string] ≤40; lang: plain|javascript|typescript|python|java|c|cpp|csharp|…; selected: string|array; spans: [{id, line, from?, label?: string ≤40, to?}] ≤40; startLine: integer; text: string ≤6000; title: string ≤60
- `graph-nodes` (svg, layer 1, structure): Nodes and edges with automatic layout (or given x/y); selection highlights a node and its neighbors, or one edge; a bound step walks a process stage by stage; a tap on a node or an edge is reported as the reader's selection.
  Props: type, id; edges: [{from, to, dashed?, directed?, id?, label?, reversed?, stage?, …}]; layout: force|layered|circular; nodes: [{id, accept?, label?, stage?, sub?: string ≤60, tone?, x?, y?}] ≤40; selected: string; step: number|string
  Minimal: {"edges":[{"from":"a","to":"b"}],"id":"gr","nodes":[{"id":"a"},{"id":"b"}],"type":"graph-nodes"}
- `illustration` (illustration, layer 2, structure): An authored SVG composition of mathematical objects, diagrams, source fragments or physical parts, drawn with path, rect, circle, ellipse, polygon, polyline, line, text and group. Parts may rotate, move, scale, fade or appear with params; anchors follow their part and links are redrawn between anchors. Semantic ink, accent, tension and muted marks are flat and theme-aware; physical materials retain surface shading. Use a caption to identify an approximate physical schematic when applicable.
  Props: type, id; anchors: [{id, part, at: [number] ×2, label?: string ≤40}] ≤60; caption: string ≤140; links: [{id, from, to, coils?, label?: string ≤40, material?, reveal?, spring?, …}] ≤40; parts: [{id, el, anchor?, children?: [object] ≤150, cx?, cy?, d?: string ≤20000, fill?, …}] ≤150; showGhost: boolean|string; viewBox: [number] ×2
- `callouts` (svg, layer 1, annotation): Numbered labels in side columns outside the drawing, each with a leader line to a target `<primitive>.<piece>` (or a whole primitive): an illustration's anchor, part or link, a code line or span, a table row, a bar row (`<bar>.<category>`, led to the tip of its bar), a space3d object, a graph's node or edge (`<from>-<to>`), a tree node, a state, a timeline event, an argument-map claim, ground, warrant or rebuttal, a parts-map region, an annotated-text span. Placed left or right automatically, sorted so leaders never cross. An axes or number-line takes an axis mark (`ax.x=2`); a point, segment or vector named whole gets a leader to its dot or middle; an assembly takes its pieces. A `state` may follow the params; states marked `reveal` stay hidden while the question is open. The primitive itself is held back until the answer unless `revealAfter: "never"`, so callouts that only name parts should set it.
  Props: type, id; items: [{n, target, label: string ≤60, reveal?, state?: string ≤160, sub?: string ≤140}] ≤12
- `highlight` (svg, layer 1, annotation): Emphasis on a primitive, node, span or interval; a declarative pointer.
  Props: type, id; interval: [number] ×2; target: string; tone: accent|tension; ttlMs: integer
  Minimal: {"id":"h1","interval":[1,2],"target":"f","type":"highlight"}
- `label-readout` (svg, layer 1, annotation): Monospace value in a frame corner, `label = value` for a symbol and `label: value` for a word (or a `format` template), number by locale or text by condition; ≤ 5 per scene. A bare value no control moves, or one that only repeats a control's param, is dropped unless it has a unit, format or chip.
  Props: type, id; chip: boolean; corner: top-left|top-right|bottom-left|bottom-right; format: string ≤60; label: string; precision: integer; tone: ink|accent|tension|muted; unit: string; value: string
  Minimal: {"corner":"top-right","id":"sum","label":"sum","type":"label-readout","value":"r.value"}
