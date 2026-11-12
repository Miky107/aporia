# Table (scenes.table, layer 1)

When: A dataset or alternatives whose rows and columns are the actual object of comparison.

- Use this for data comparison, not as the default for a mathematical matrix or a list of worked calculations. Preserve the geometry of mathematical objects with grid, illustration or a custom composition.
- Distinguish computed results from assumed inputs; provenance does not make a redundant table explanatory.
- Bars only when comparing magnitudes.
- Counts or frequencies: one bar per category, values: true, largest first; a callout names a row as '<bar>.<category>'.

Ready in the library (aporia_show scene=<id> shows it with no composing):
- `before-after-table`: Before and after a change, with the provenance of each number
- `samples-with-provenance`: Three measurements with their provenance

API example (Where water boils at three altitudes); accepted as written. Adapt its composition to the current evidence, not just its labels:

```json
{"primitives":[{"type":"table","id":"boil","columns":[{"key":"place","label":"Place"},{"key":"altitude","label":"Altitude","unit":"m"},{"key":"boils","label":"Water boils at","unit":"°C"}],"rows":[{"_id":"coast","place":"Sea level","altitude":0,"boils":100,"_prov":"source"},{"_id":"town","place":"Mountain town","altitude":2000,"boils":93,"_prov":"computed"},{"_id":"peak","place":"High peak","altitude":4000,"boils":87,"_prov":"assumed"}]}],"question":{"text":"Which of these numbers would you check before trusting the table?","expects":{"kind":"choice_free"}}}
```

Primitives (from the catalog; `?` marks an optional field):
- `table` (svg, layer 1, structure): Small sortable table; last-resort structure and universal degradation target.
  Props: type, id; columns: [{key, label, unit?, width?}] ≤8; diffFrom: [string] ≤50; highlightRow: integer|string; rows: [{_id?, _prov?, _tone?, _toneWhen?: {when: string ≤400, then, else?}, …}] ≤50; sortBy: string
  Minimal: {"columns":[{"key":"n","label":"n"},{"key":"s","label":"sum"}],"id":"tb","rows":[{"n":4,"s":1.75}],"type":"table"}
- `bar` (svg, layer 1, mark): Categorical or binned bars; the category names replace the numeric ticks of their axis.
  Props: type, id; data: string|array ≤60; on: string; orient: vertical|horizontal; tone: ink|accent|tension|muted; values: boolean; x: string; y: string
  Drawn on: axes (on: "<its id>")
  Minimal: {"data":"counts","id":"b","on":"ax","type":"bar","x":"label","y":"n"}
- `matrix-heat` (svg, layer 1, mark): Matrix of numbers, each cell shaded by its value, drawn over a grid frame of the same size.
  Props: type, id; on: string; scale: linear; tone: accent|tension|muted; values: [[number|string] ≤32] ≤32
  Drawn on: grid (on: "<its id>")
  Minimal: {"id":"m","on":"g","type":"matrix-heat","values":[[1,2,3],[4,5,6],[7,8,9]]}
- `label-readout` (svg, layer 1, annotation): Monospace value in a frame corner, `label = value` for a symbol and `label: value` for a word (or a `format` template), number by locale or text by condition; ≤ 5 per scene. A bare value no control moves, or one that only repeats a control's param, is dropped unless it has a unit, format or chip.
  Props: type, id; chip: boolean; corner: top-left|top-right|bottom-left|bottom-right; format: string ≤60; label: string; precision: integer; tone: ink|accent|tension|muted; unit: string; value: string
  Minimal: {"corner":"top-right","id":"sum","label":"sum","type":"label-readout","value":"r.value"}
- `highlight` (svg, layer 1, annotation): Emphasis on a primitive, node, span or interval; a declarative pointer.
  Props: type, id; interval: [number] ×2; target: string; tone: accent|tension; ttlMs: integer
  Minimal: {"id":"h1","interval":[1,2],"target":"f","type":"highlight"}
