# Author a reusable stage

Use `stage` for composed objects, measured layouts, exact mathematical notation
and explicit visual transformations. Choose the relation first: what remains the
same, what changes, and which marks make that change observable? Keep the figure
at the conversation's current level. Do not assemble the whole explanation at once.

Read `design` and `inspection` before authoring. Read `mathematics` for formulas
and matrix parts, `motion` for timelines, and `cameras` for framing. These are
technical references for the author, not extra teaching steps or reader menus.

## Definition and units

A scene primitive is `{type: "stage", id, composition, caption?, aspect?, fallback?}`.
`composition` has `nodes`, optional `viewBox: [width, height]`, `viewports`, `palette`
and `bindings`. Each node has an English internal `id` and `kind`. Put all visible
text and accessible names in the reader's language. English examples here are API
examples; translate labels before using them for another language.

Coordinates and font sizes are scene pixels unless `coordinates` names an axes
node. Rotations are degrees. Values may be numbers or expressions in Aporia's
expression language, using `$parameter`. No JavaScript evaluation is involved.
Use measured groups and `viewportWidth`/`viewportHeight` expressions for layout.
Responsive rows wrap and explicit viewports stack below 480 px. A small viewport
must remain readable; do not shrink a poster to fit it.

Object kinds:

- Structure: `group`, `tracker`, `number`, `text`, `math`, `matrix`.
- Geometry: `rect`, `circle`, `ellipse`, `line`, `arrow`, `polygon`, `path`.
- Coordinates and calculation: `axes`, `plot`, `area`, `vectorField`, `trace`.
- Related annotations: `outline`, `underline`, `brace` with `source`.
- Adapters: `primitive` with a native SVG primitive; `image` with an asset ref.

Common visual fields are `x`, `y`, `scaleX`, `scaleY`, `rotate`, `opacity`, `visible`,
`width`, `height`, `radius`, `role`, `fill`, `strokeWidth`, `fontSize`, `growth`,
`growthOrigin`, `draw`, `fillProgress`, `trimStart`, `trimEnd` and `emphasis`.
Contour construction requires geometric shapes/paths, formulas/matrices or
explicit imported SVG geometry. Ordinary text, numeric labels, axes, images,
primitive adapters and native 3D panels use opacity or growth; fractional
contour fields on them are refused. Binary `draw: 0 | 1` may hide or show the
whole object. A group's contour settings also apply to its descendants, so
use opacity for a group that mixes geometric and non-geometric content.
`value` holds a numeric, vector or complex tracker; a `number` displays it using
locale-aware formatting. Use number objects for changing numerical readouts.
Typeset formulas represent notation; motion alone does not verify their values.

`parent` composes transforms. A group may have `layout: {mode, gap?, columns?}`,
where mode is `row`, `column`, `grid` or `overlay`. `place: {target, side, gap?}`
positions a node relative to measured bounds. A connected line uses
`from: {target, at?}` and `to: {target, at?}`; anchors are center/top/bottom/left/right.
`clip` and `mask` name geometry definitions; mark a reusable definition
`definition: true`. Group clipping also affects descendants.

Anchor, placement and related-annotation targets may name a declared formula term,
matrix cell or imported geometric part: `formula.term`, `matrix.cell_0_1` or
`drawing.part`. These are local stage identities; presentation updates qualify
them as `<primitive>.<node>.<part>`. Their bounds follow part motion, group
transforms and SVG letterboxing. Use these references instead of guessing where
a changing term will appear. Unknown parts and cyclic dependencies are refused.

Roles use the host's ink/muted/accent/tension/background colors or an explicit
hex color. `palette` declares up to 16 named roles, each a hex color or
`{light, dark}` pair. Keep one role consistent across representations; reserve
strong emphasis for what is being discussed. Inspect contrast in both themes.

`copyOf` copies a definition with explicit overrides. `ctx.stage.copyGroup`
clones a subtree and remaps its internal identities. Correspondences between
representations must be declared; the engine cannot decide semantic equivalence.

## Reader interaction

Nothing is automatically a button. `selectable: true` or `drag` requires an
accessible `label` in the reader's language. A drag declares `x` and/or `y`
parameter names and optional `min`, `max`, `step`. Each coordinate must directly
reference that parameter, such as `x: "$position"`; use a parent transform or axes
for scaling. Declare reader-owned ranged model parameters. The model's precision
and range remain authoritative. Keyboard arrows manipulate the same quantities.

Keep needed quantity controls below the drawing. Teaching states do not create
sliders, selection menus or advance buttons. Animation controls belong only to a
meaningful temporal process; a highlight alone is better selected directly.

## Absolute presentation and choreography

The scene's existing `presentation` gains `objects`: a map from qualified
`<primitive>.<node>` ids to absolute property overrides. Each state starts from
base definitions; it does not inherit the previous state's overrides. State
names stay internal. Choose a state through `aporia_update presentation=<id>`.
Use `transition: "animate"` when a correspondence or mechanism benefits from
motion; the default is `cut`.

`transitions` is an optional array of `{from, to, clips}`. A clip is a tween,
pause, marker, sequence, parallel or stagger composition. A tween has
`{kind: "tween", target, property, to, duration, from?, easing?}`; a composition
has `{kind, clips}` and stagger also has `delay`. Durations are milliseconds.
Overlapping writes to the same property are rejected. The choreography must
reach the absolute destination for every animated property, including defaults
omitted from that state. A temporary emphasis must return to that value before
completion; an undefined or different endpoint is rejected before publication.
Interrupted tracks start from current appearance. Numeric `visible` interpolates
as an alpha gate; zero also removes the representation from focus and access.
Sequence outgoing and incoming annotations instead of stacking two explanations.

A native stage can also continue across an open figure's version update. Keep
object ids, kinds and coordinate hierarchies stable and request `transition:
"animate"` with the new presentation. Resources prepare while the old version
remains usable; motion starts at publication from its latest appearance. Changed
kinds, moved parents and incompatible viewports do not acquire guessed
correspondences. Declare an explicit outgoing/incoming construction for them.
Inspect an interrupted version update, including a reader gesture during loading.

Reopen or jump directly to an absolute state. Reduced motion reaches that same
state immediately. Finishing motion does not advance teaching, establish
understanding, create a prediction or count as a reader gesture. A new question
has its own evidence and state. Use the conversation to decide what follows.

## Programmatic use

A sandbox requests `libs: [stage]`, adding `math` for mathematical typography.
Use `await ctx.stage.mount(definition, {presentation?})`; locale, theme, params,
size, visibility, selection and cleanup follow the sandbox context. The facade
also exposes the same geometry, composition and effect helpers as the native
kernel. Keep physical quantities in model parameters and transient poses in
motion. Register disposal for additional resources your own program allocates.

Use `handle.input(params)` for reader quantities and `handle.update({params})`
for authored or restored state. Reader input yields the corresponding actor's
tracks from its current appearance until the next requested presentation; other
actors continue. A native piece's bound local axis equals its snapped parameter;
other displayed components stay fixed. Keyboard and pointer input start from
the displayed coordinate and snap it into the declared domain, even if authored
motion placed it outside that range. The facade propagates this distinction and the model's parameter
ranges automatically. `ctx.onParams` optionally receives `source: "reader"` as
its second argument and explicitly edited parameter names as its third. A
same-value exact commit still takes control; untouched parameters keep their
tracks. Reader input also releases expression-backed visual properties and trackers
from competing presentation tracks. Unrelated objects continue animating.
Continuous gestures use `step: 0`; keyboard increments
still follow the model domain. Reader-started playback stops when the figure
leaves the viewport or the document becomes hidden, without recording a settle.

The widget saves edited parameter names with the existing quantity values, not
transient actor poses. Reopening restores their bound coordinates directly;
unmapped properties reconstruct the saved presentation's absolute final state.
A new presentation releases those holds. Queued saves from an older presentation
cannot override it, even after returning to the same state identifier. Native
stages and `ctx.stage` handle this recovery automatically; custom programs can
read `ctx.readerParameters` when reconstructing their own motion ownership.
Keep final model quantities consistent with the geometry: animate a parent or
an explicit tracker when changing representation, rather than hiding a different
quantity in a bound object's final coordinate override.

## Inspect before showing

`aporia_preview` can select `presentation: "state"` or sample
`transition: {from, to, progress}`. Inspect start, intermediate and final poses,
light/dark and narrow/desktop. A draft identity without rendered pixels is not
inspection. WebGL and sandbox programs require actual host-browser review.
Test direct manipulation, keyboard use, interruption and reopening while checking
that the figure agrees with the explanation and its calculations. Repair the
shared cause when a layout or interaction fails, then recheck affected states.

## Seekable time and source assets

Use a numeric tracker named by `composition.clock` when geometry depends on time.
A timeline changes that tracker's `value`; deformation expressions read `t` in
seconds. A direct state supplies the same absolute tracker value, so reopening,
seeking and reduced motion produce the same geometry without prior playback.
Traces reconstruct only their bounded window. Do not accumulate display-frame
steps or use animation completion as learning evidence.

Read `assets` for sourced `image` and `svg` nodes, project resource references and
part identities. Read `cameras` for `space3d`, projected annotations and linked
2D/3D views. Load the references needed for the relationship being explained;
additional rendering capabilities do not justify a larger or busier figure.

Presentation parameters take effect when the next state is requested. For motion
of a physical quantity or a computed relation, animate a tracker and bind the
geometry to it; do not expect `states.params` to interpolate. Transition previews
use the destination's parameters, matching the open figure. The server checks
prepared start, quarter, midpoint and final transition geometry before saving. These
checks catch unsupported operations and invalid geometry, not explanatory quality;
inspect the rendered sequence and its calculations before showing it.

Keep the rendered composition within 4000 CSS pixels of height. Use a framed
viewport for a large coordinate space rather than extending the document to its
full world bounds. The widget respects a native stage's declared aspect and
negotiates extra content height again after a host re-layout.
