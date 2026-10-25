# Scene stage

`@aporia/scene-stage` provides one object model for programmatic and
JSON-authored compositions. It uses the scene runtime's motion clock and
retained SVG renderer. Mathematics is loaded separately from `./prepare`
or `./math`; the main entry does not load MathJax or its fonts.

## Object model

Compile a definition with `compileStage`, prepare mathematics and native
primitive adapters with `prepareStage`, and use `renderStage` for SVG or
`mountStage` for a retained browser view. Pass the prepared result in the
render context. A context supplies dimensions, locale, semantic colors,
parameters and optional visual pose, selection and viewport cameras.

Every object has a stable ID. `parent` composes transforms; `coordinates`
uses the named axes' mathematical units. Row, column and grid layouts use
measured bounds. Responsive rows wrap; explicit viewports stack below
480 px. Layout and camera are independent. Masks and clipping on a group
also apply to its descendants. Bounds describe geometry before clipping.

Use `copyOf` for a definition copy with explicit overrides, or `copyGroup`
to clone a subtree and remap its internal references. Related outlines,
underlines and braces use `source`; connected lines use `from`/`to` anchors.
No object is interactive unless it declares selection or a parameter drag.
Interactive objects require a label in the reader's language.

## Motion and states

The motion package composes sequences, parallel clips, staggered starts,
keyframes, waits and markers. Durations are milliseconds. `seek(progress)`
is normalized; pure timeline samples use milliseconds. Geometry expressions
and bounded traces use a `time` context value in seconds.

`StagePlayer` reconstructs each presentation from base values plus absolute
state overrides. It rebases interrupted tracks from the current appearance,
restores a saved state directly, pauses offscreen, supports reverse playback
and yields manipulated targets. It never creates teaching controls or writes
learning evidence. An authored choreography must reach its destination state.
Reduced motion applies the final state. Each animated lane must end on its
absolute base-plus-state value; temporary emphasis returns before completion.
Numeric visibility fades alongside opacity, including nested parts and 3D
groups. Zero visibility removes inactive objects from drawing and focus.

Helpers provide appearance, disappearance, growth from an edge, drawing,
erasing, explicit replacement, subsets, passing highlights, path following,
path morphing, affine maps and formula-part matching. Effects are opt-in.
A path morph requires compatible subpaths and holes; topology changes need
an explicit separation and reconstruction.

## Mathematics and geometry

MathJax 4.1.3 typesets the entire expression as SVG using packaged font data.
`{{termId}}` placeholders identify declared parts without breaking fraction,
script or delimiter layout. Repeated terms need distinct IDs or an explicit
mapping; textual matching is opt-in and rejects ambiguity. Matrices expose
`cell_row_column` parts, with helpers for rows, columns and cell bounds.
Formula matching preserves relative affine transforms, including reflection
and shear. A visual transformation does not establish algebraic equivalence.

The geometry helpers include SVG paths/arcs, parametric curves, sampled
surfaces, coordinate conversion, nonlinear deformations, Riemann partitions,
secants, tangents and vector fields. Streamlines use the existing fixed-step
RK4 integrator and a bounded trajectory cache. Dependencies reject cycles and
competing writers. Expressions use Aporia's parser, never JavaScript eval.

## Budgets and lifecycle

A composition allows 400 nodes, 50,000 sampled points, 12 dependency levels
and 12 viewports. Motion keeps the existing 1,024-clip and 60-second budgets.
The mathematical geometry cache is an in-memory 16 MiB LRU. This package
adds no persistent browser storage. Mount disposal removes listeners, DOM
and pending motion callbacks. Pure rendering remains available for previews.

These tools do not guarantee visual quality. Review the actual start,
intermediate and final appearances at desktop and narrow widths, in both
themes. Check identity, calculations, legibility, keyboard access and live
interruption against the explanation being given.
