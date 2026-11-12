# Annotated text (scenes.annotated_source, layer 1)

When: A text, a quotation or a ticket that must be read closely.

- Quotations are literal; never rewrite them.
- Callouts point at a specific fragment.
- A span's role shows as a tag beside its line unless a callout names it; give a span a tone (accent, tension, muted) when its colour carries meaning, or set roleTags: false.

API example (The signs of a phishing message); accepted as written. Adapt its composition to the current evidence, not just its labels:

```json
{"primitives":[{"type":"text-frame","id":"mail","text":"Your account will be closed today. Click the link below and type your password to keep it."},{"type":"annotated-text","id":"marks","on":"mail","spans":[{"id":"threat","start":0,"end":34,"role":"pressure"},{"id":"link","start":35,"end":55,"role":"request"},{"id":"secret","start":56,"end":90,"role":"request"}]}],"question":{"text":"Which fragment asks for something a real bank never asks for?","expects":{"kind":"span_ref"}}}
```

Primitives (from the catalog; `?` marks an optional field):
- `annotated-text` (svg, layer 1, structure): Text with addressable spans; the truth model is the structure of the text (R-02).
  Props: type, id; hidden: [string]; links: [{from, to, label?}]; on: string; roleTags: boolean; spans: [{id, start, end, role?, tone?}] ≤80
  Drawn on: text-frame (on: "<its id>")
  Minimal: {"id":"at","on":"tf","spans":[{"end":7,"id":"s1","role":"subject","start":0}],"type":"annotated-text"}
- `text-frame` (svg, layer 1, frame): Plain text block frame for annotated-text; spans addressed by character offsets.
  Props: type, id; lang: string; text: string ≤4000
  Minimal: {"id":"tf","lang":"es","text":"El gato duerme","type":"text-frame"}
- `callouts` (svg, layer 1, annotation): Numbered labels in side columns outside the drawing, each with a leader line to a target `<primitive>.<piece>` (or a whole primitive): an illustration's anchor, part or link, a code line or span, a table row, a bar row (`<bar>.<category>`, led to the tip of its bar), a space3d object, a graph's node or edge (`<from>-<to>`), a tree node, a state, a timeline event, an argument-map claim, ground, warrant or rebuttal, a parts-map region, an annotated-text span. Placed left or right automatically, sorted so leaders never cross. An axes or number-line takes an axis mark (`ax.x=2`); a point, segment or vector named whole gets a leader to its dot or middle; an assembly takes its pieces. A `state` may follow the params; states marked `reveal` stay hidden while the question is open. The primitive itself is held back until the answer unless `revealAfter: "never"`, so callouts that only name parts should set it.
  Props: type, id; items: [{n, target, label: string ≤60, reveal?, state?: string ≤160, sub?: string ≤140}] ≤12
- `highlight` (svg, layer 1, annotation): Emphasis on a primitive, node, span or interval; a declarative pointer.
  Props: type, id; interval: [number] ×2; target: string; tone: accent|tension; ttlMs: integer
  Minimal: {"id":"h1","interval":[1,2],"target":"f","type":"highlight"}
