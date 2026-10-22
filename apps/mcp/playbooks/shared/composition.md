# Compose around evidence, not a topic template

Before choosing primitives, connect the person's current question to something
visible: the subject, the changing quantity or relation, the model or source
that supports it, and the action that reveals it. Then choose the representation.
A library scene is useful only if its assumptions, evidence and interactions fit
this request. A valid example is API documentation, not a design to reskin.

## Translate a visual reference into an authored composition

Before drawing, extract the reference's visual argument: what one mark means,
which representations correspond, what receives emphasis and what the reader
can change. Write a short working brief with the shared data/state, semantic
roles, panel arrangement and intended interaction. Reproduce those relationships
using supported primitives; copying the reference's colors alone is insufficient.
Keep exploratory reproductions local unless the person requests shipping them.

Resolve visual hierarchy with geometry, alignment, whitespace and selective
emphasis. Use restrained surfaces and borders so the mathematical object carries
the explanation. Inspect the rendered size of labels and indices, not just their
font-size in an SVG viewBox. At narrow widths, recompose coordinates or stack
linked views instead of scaling a desktop diagram until its notation is tiny.

For linked numerical views, verify one selected case and a changed input against
the same calculation, including signs, units and index direction. A weighted sum
must change its numerical result when an input changes; selection alone only
changes emphasis. Inspect both behaviors separately, including keyboard focus
after redraw. A successful schema check does not establish this correspondence
or visual quality; follow the inspection procedure before presenting the result.

## Linked apparatus and measurement

For a resonator experiment, connect a recognizable device to its transmission
spectrum. The heater and coupling gap drive one model; geometry, resonance and
readings derive from it. Device and plot need separate regions or an authored
sandbox composition, not overlaid independent canvases. Keep the important
inputs below the drawing. On narrow screens, stack the linked panels without
shrinking their labels. Introduce equations in chat when they become necessary.
A schematic device and a toy optical model must not masquerade as paper data.

## A program and its changing state

For programming, connect the actual source fragment to inputs, variables and
output. Show what changed, not just the currently highlighted line. Identify
whether the trace comes from a real run, an interpreter or authored example.

For MLIR, keep the original operation identifiable as the transformation script
matches it. When explaining tiling, change the payload IR and iteration geometry
together. A tile-size change must agree with loop steps, slice dimensions and
counts. The agent can then expose handle consumption as the conversation reaches
it. Keep code, transform and geometry linked; stack on mobile and allow readable
horizontal code scrolling. Do not claim illustrative generated IR was compiled.

## Attention without a wall of boxes

Start from the ambiguity in the sentence if that is the person's gap. A word is
not always a token, and a token is not its vector. Introduce those distinctions
when needed. Follow the same example into embedding components, projected Q/K
vectors, similarities, weights and the weighted V output. Use coherent shapes,
numbers and identities across views. A 2D or 3D projection must say what it
preserves and omits. A flow diagram is appropriate for dependencies, not as the
answer to a question about vector direction or matrix multiplication.

Pedagogical representation changes come from the conversation, using set, focus
or a patch of the same figure. A reader control changes the current mathematical
object; it does not ask the person which pedagogical view the AI should choose.

## Real structures and source material

For anatomy, determine whether the question is recognition, attachment, motion
or spatial relations. A sourced image may answer recognition better than a mesh;
a moving cutaway may answer articulation better than a rotatable exterior. Check
silhouette, names, contacts and motion against appropriate references. Distinctive
geometry matters; adding more generic solids does not establish fidelity.

For Capital or another text, the excerpt itself is the object. Anchor claims,
premises, tensions and objections to exact spans and provenance. Keep the
interpretation in chat. Do not replace the source with cards of invented prose.

For a slow query, show evidence such as the plan, row counts or operation timings
at the bottleneck. A generic SQL pipeline does not diagnose the supplied query.
For hypotheses, distinguish observed data, proposed causal links and competing
explanations visually; do not draw a conjecture as established fact.

For cinematic handoffs and camera framing, read the shared motion procedure
(`aporia_guide` topic `motion` or `references/shared/motion.md`).

## How the figure progresses

Separate physical or computational exploration from teaching progression. The
person may sweep time, drag a point, select a structure or step a real execution.
The agent chooses the next representation after the person's reply. Retain stable
ids, units and visual roles, and retrieve the latest saved spec/live state before
editing it in another conversation. Do not reuse a prediction as evidence for a
new question, and do not infer understanding from a click.

## Correspondence across geometry, numbers and notation

Several representations are useful when they expose different properties of the
same object. For example, bar height can show a probability's magnitude while a
matrix locates its exact entry. Keep the data, selected indices, axis orientation,
normalization and numerical precision consistent across both. A selected mark
must identify the corresponding cell or term unambiguously; do not add a second
view that merely repeats the first without revealing anything new.

Assign colors to semantic roles for this explanation, then preserve those roles
across objects, mathematical symbols, labels and relevant source/code spans.
Use position, shape and labels as well, so color is not the only link. Introduce
new roles progressively rather than showing a large unfamiliar legend at once.
Do not hardcode a topic's palette into the engine.

Equations and notation can themselves be the visual object: align corresponding
terms, indices, weighted edges and outputs so the operation is visible. Use the
engine's supported typography, legible subscripts and consistent spacing; do not
paste unsupported typesetting commands as figure labels. Put long derivations or
explanatory paragraphs in chat. A weighted computation diagram with explicit
inputs and an actual sum can be clearer than a complex 3D object. Judge the
information it makes visible, not whether it contains nodes or looks elaborate.

## Matrix and tensor explanations

Choose the view from the relation being explained. For a small matrix, expose
its entries and row/column correspondence; a heatmap with tooltip-only numbers
is insufficient for someone learning multiplication. Connect the selected row,
column, products and resulting entry, or show how basis vectors transform when
the question is geometric. Use a heatmap for magnitude patterns and link it to
readable values when exact arithmetic matters. A higher-dimensional projection
must identify its dimensions and omitted information. Do not substitute a table
of prose or two unrelated colored squares for the requested visual mechanism.

For `grid`, consult its current property descriptions before composing: expression
locals are zero-based `i` (row) and `j` (column). `cellLabel` evaluates a numeric
expression, not a string or JavaScript callback. For example, a diagonal value
can be `i == j ? (i == 0 ? 2 : 5) : 0`. Do not guess `row`, `col`, `x` or `y`
as aliases. A validation failure should lead to reading the rejected property's
contract, not changing unrelated layout fields.
