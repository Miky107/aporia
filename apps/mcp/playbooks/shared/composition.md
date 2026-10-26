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

Connect the relevant physical structure to the quantity being measured. Geometry,
parameters and plotted readings should derive from one model. Use separate
regions or an authored composition for independent panels; stack them on narrow
screens. Keep important inputs below the drawing and introduce equations in chat
when needed. Distinguish a schematic or toy simulation from measured source data.

## A program and its changing state

For programming, connect the actual source fragment to inputs, variables and
output. Show what changed, not just the currently highlighted line. Identify
whether the trace comes from a real run, an interpreter or authored example.

Choose the changing object from the question. During execution it may be a value,
reference or side effect. During analysis it may be a fact learned about source
objects; show its origin, the rule that uses it and the resulting changed facts.
During transformation, show which parts correspond and what operation rewrites
them. Keep the analyzed program distinct from the analysis state. Use only the
steps supported by the inspected method, labeling any simplified trace as such.
A final yes/no classification is a result, not the construction of that result.
Link source fragments to the affected objects instead of asking the reader to
reconstruct those connections from two code blocks and a table. A graph of phase
names alone is equally insufficient: its edges must expose the relation at issue.

When a program transforms data or code, preserve the identity of the original
object across its before/after states. Keep source, execution state and resulting
geometry or output consistent. Parameter changes must agree with the displayed
bounds, counts and values. Stack linked regions on narrow screens and allow
readable horizontal code scrolling. Do not present an authored trace as a real
execution or a generated source fragment as successfully compiled.

## Changes between representations

Start from the representation the person currently understands. Introduce new
objects and notation as they become necessary, preserving identities and data
through each change. A spatial projection must state what it preserves and omits.
Use a flow diagram for dependencies, geometry for spatial relationships and
aligned values for exact arithmetic; one representation cannot substitute for all
three. Teaching progression follows the conversation. Reader controls manipulate
the current phenomenon rather than choose the next teaching representation.

## Real structures and source material

For a physical structure, determine whether the question concerns recognition,
connections, motion or spatial relationships. Select an inspected image, cutaway,
2D diagram or 3D model accordingly. Verify distinctive geometry, names, contacts
and movement against appropriate sources; generic solids do not establish fidelity.

When studying a text, use the actual excerpt with claims, premises and objections
anchored to exact spans. Keep interpretation in chat. When diagnosing a system,
show its inspected measurements, trace or logs at the suspected bottleneck.
Distinguish observations, proposed causal links and competing explanations;
do not replace the supplied evidence with a generic pipeline or invented prose.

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
