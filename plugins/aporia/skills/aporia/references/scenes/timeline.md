# Timeline (scenes.timeline, layer 1)

When: Facts or steps that matter by their order.

- The order is the content.
- Every event carries its source or provenance.
- Events with a lane draw in named rows; end makes a span; state (done, pending, missed) styles the mark.

API example (Making a loaf of bread); accepted as written. Adapt its composition to the current evidence, not just its labels:

```json
{"model":{"kind":"timeline","data":{"events":[{"id":"mix","label":"Mix and knead","order":1,"provenance":"general"},{"id":"rise","label":"First rise","order":2,"provenance":"general"},{"id":"shape","label":"Shape the loaf","order":3,"provenance":"general"},{"id":"bake","label":"Bake","order":4,"provenance":"general"}]},"checks":[{"structure":"ordered"}]},"primitives":[{"type":"timeline","id":"bread","events":[{"id":"mix","at":"0","label":"Mix and knead"},{"id":"rise","at":"1","label":"First rise"},{"id":"shape","at":"2.5","label":"Shape the loaf"},{"id":"bake","at":"3.5","label":"Bake"}]}],"question":{"text":"Put these steps in order, from the first to the last.","expects":{"kind":"order"},"probe":{"order":"events"}}}
```

Primitives (from the catalog; `?` marks an optional field):
- `timeline` (svg, layer 1, structure): Dated events on a horizontal axis with zoom and one selected event.
  Props: type, id; events: [{id, at, label, end?, lane?: string ≤40, state?}] ≤60; range: array ×2; selected: string
  Minimal: {"events":[{"at":"1789-07-14","id":"e1","label":"Bastille"}],"id":"tl","type":"timeline"}
- `callouts` (svg, layer 1, annotation): Numbered labels in side columns outside the drawing, each with a leader line to a target `<primitive>.<piece>` (or a whole primitive): an illustration's anchor, part or link, a code line or span, a table row, a bar row (`<bar>.<category>`, led to the tip of its bar), a space3d object, a graph's node or edge (`<from>-<to>`), a tree node, a state, a timeline event, an argument-map claim, ground, warrant or rebuttal, a parts-map region, an annotated-text span. Placed left or right automatically, sorted so leaders never cross. An axes or number-line takes an axis mark (`ax.x=2`); a point, segment or vector named whole gets a leader to its dot or middle; an assembly takes its pieces. A `state` may follow the params; states marked `reveal` stay hidden while the question is open. The primitive itself is held back until the answer unless `revealAfter: "never"`, so callouts that only name parts should set it.
  Props: type, id; items: [{n, target, label: string ≤60, reveal?, state?: string ≤160, sub?: string ≤140}] ≤12
- `highlight` (svg, layer 1, annotation): Emphasis on a primitive, node, span or interval; a declarative pointer.
  Props: type, id; interval: [number] ×2; target: string; tone: accent|tension; ttlMs: integer
  Minimal: {"id":"h1","interval":[1,2],"target":"f","type":"highlight"}
- `label-readout` (svg, layer 1, annotation): Monospace value in a frame corner, `label = value` for a symbol and `label: value` for a word (or a `format` template), number by locale or text by condition; ≤ 5 per scene. A bare value no control moves, or one that only repeats a control's param, is dropped unless it has a unit, format or chip.
  Props: type, id; chip: boolean; corner: top-left|top-right|bottom-left|bottom-right; format: string ≤60; label: string; precision: integer; tone: ink|accent|tension|muted; unit: string; value: string
  Minimal: {"corner":"top-right","id":"sum","label":"sum","type":"label-readout","value":"r.value"}
