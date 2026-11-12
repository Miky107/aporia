# Mathematical typography and correspondences

Read this when exact notation or correspondence between terms is part of the
visual argument. Keep unfamiliar notation tied to its purpose and a concrete
example in chat. A fully typeset derivation does not establish that the person
understands its transformations.

## Whole expressions

A stage `math` node has `tex`, `parts?` and `fontSize`. MathJax 4.1.3 typesets the
whole expression into SVG with packaged font data, preserving fractions, scripts,
delimiters and alignment. It requires neither a LaTeX installation nor a CDN.
A sandbox requests both `stage` and `math`. Never replace a formula with guessed
text spacing or split it into independently typeset fragments to fake alignment.

Use `{{termId}}` in the expression and declare `parts: {termId: "TeX"}`. Every
occurrence needs its own id, even if two terms have identical text. Unknown,
unused or repeated ids are refused. Do not use resource or styling macros.
Use scene visual roles to associate terms with the same objects elsewhere.

A `matrix` has `values`: a rectangular array of numbers or TeX strings. Cells
have `cell_row_column` identities. `ctx.stage.matrixCell`, `matrixRow`,
`matrixColumn` and `cellBounds` address those parts. Numeric values should agree
with the same model used by linked vectors, geometry or calculations.

Connect or annotate a term through its measured identity. For example, an arrow's
`from: {target: "formula.numerator", at: "bottom"}` remains attached when that
term moves; an `outline` or `brace` may use `source: "matrix.cell_0_1"`. Part
translation is in scene pixels and rotation or growth uses the part's geometric
center. Group transformations compose around it. A direct final pose and an
intermediate sample use the same bounds; do not maintain a separate annotation
position for each presentation state.

## Explicit transformations

`ctx.stage.matchParts(source, target, {map?, byText?})` prefers stable ids. Textual
matching is opt-in and accepts only unambiguous matches. Declare correspondences
for repeated terms, copies and separations. Do not quietly match identical words
or symbols that play different roles.

`matchFormula(from, to, matches, duration)` takes measured formulas with
`{id, graphic, matrix, fontSize}`. It preserves their relative affine mapping,
including reflection and shear, moves corresponding terms, clears outgoing
notation and exposes the destination. A match may declare `bend: [dx, dy]` to
separate crossing paths. Give operators stable identities too when they move.
Inspect the midpoint: endpoint correctness does not prevent terms colliding.

Use explicit copies for one-to-many relationships. Separate and reconstruct
objects with incompatible topology. A text label becoming numeric components
and then a spatial vector needs a staged handoff between related objects; it is
not an arbitrary glyph-to-mesh deformation. A projection must make its losses
clear in the explanation.

Visual matching does not certify algebraic equivalence. Back every computed
value or asserted equality with the model and its checks. Use `number` objects
for continuously changing numbers instead of retypesetting a long formula on
every animation frame. Keep expressions brief and focused on the current relation.

## Review

Review the full typeset expression as well as each moving term. Look for clipped
glyphs, unreadable indices, changing roles, duplicated or lost terms and misleading
simultaneous states. Review both themes and the actual narrow viewport. Test
arbitrary seeks and a direct reconstruction of the final state. Typography is
cached in memory with a 16 MiB LRU; no persistent browser font cache is added.

## Construct and emphasize selected notation

`ctx.stage.draw(target, duration)` traces geometric contours before filling them;
`erase` clears them. A target may be a whole formula or an identified term. Use
`writeParts` or explicit staggered clips when a particular term order reveals the
relationship. `draw`, `fillProgress`, `trimStart` and `trimEnd` reconstruct directly
from their current values; they do not depend on an earlier frame. Named parts
also accept opacity, visibility, growth, affine transforms, semantic `role` and
emphasis. A hidden or completely undrawn object has no keyboard hit target.

Contour construction supports native paths and prepared mathematical glyphs.
For imported SVGs, it requires explicit geometric paths: use opacity for source
text or reused `use` instances, or author the needed geometry as stage objects.
Clip definitions keep their geometry while the visible artwork is constructed.
Review the outline, fill and final appearance separately. Do not add tracing or
pulses when a direct cut makes the relation clearer.

Semantic role names select theme-aware colors. For a continuous color track,
use explicit hex endpoints with a matching base role; arbitrary role names are
categorical state choices. Inspect the chosen colors against both backgrounds.
