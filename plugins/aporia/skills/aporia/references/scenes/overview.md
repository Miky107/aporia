# Scenes

## Spec anatomy

aporia_show takes spec, a JSON object. Only primitives is required:

- version: optional; "2" when absent.
- model: optional for a figure without math (a neutral model is filled in). For a curve: {kind: "function", expr: "<expression in x>", domain: [min, max]}.
  - model.params: {name: {init, range: [min, max], step}}: what a control moves.
  - model.derived: {name: "<expression>"}: values computed from the params; {expr, label, unit, chip: true} also draws it as a chip at the top of the figure.
  - model.checks: optional, [] when absent; assertions that must hold, e.g. [{at: {x: 0}, expect: {y: 1}}].
- primitives (required): [{type, id, ...props}], 1 to 12. ids are lowercase: a-z, 0-9, "-" and "_". A mark on axes says on: "<axes id>".
- layout: {arrange: "row"|"column", regions: [{id, primitives: ["<primitive id>"]}]}. Keep each frame and its overlays in the same region. For authored coordinates inside one drawing, use illustration or sandbox.
- interaction: optional, at most 6 controls: [{kind: slider|stepper|toggle|select|play, label, sets: "<param>"}]; range and step come from the param.
  - {kind: "drag", capture: "<point id>", sets: "<param>", setsY?: "<param>", label}: the person moves the mark itself (setsY: in 2D); up to 8 drags, not counted as controls.
- question: optional, the prediction asked in chat: {text, expects: {kind: direction|value|order|shape|choice_free|span_ref|form|stance}, probe?}.
  - probe {readout, param, from, to} lets the server compute the truth; that readout carries revealAfter: "prediction".
  - tables, readouts, callouts and prediction overlays wait for the prediction; a table the question is asked about, or callouts that only name parts, set revealAfter: "never" to show before the answer.

Expressions: "$name" reads a param or a derived value (radius: "$r", value: "$area"); "<id>.<value>" reads a value a primitive computes ("sim.v" for a simulation state). Expressions use x, $params, pi, + - * / ^ and the functions sin, cos, tan, asin, acos, atan, exp, ln, log10, sqrt, abs, floor, ceil, round, sign, min, max, dot, norm, angle.
Functions with several arguments: atan2(y, x), clamp(x, lo, hi), lerp(a, b, t), pow(base, exponent), sum(expr, var, from, to), integral(expr, var, a, b), derivative(expr, var, at), riemann_left(expr, var, [a, b], n), riemann_right(expr, var, [a, b], n), riemann_mid(expr, var, [a, b], n), trapezoid(expr, var, [a, b], n), normal_pdf(x, mu, sigma), binomial_pmf(k, n, p). Over the model's own curve and domain, riemann_left($n), trapezoid($n) and integral are shorthands (e.g. derived: {"est": "riemann_left($n)"}).
Up to 24 derived values, each ≤ 400 characters, may read each other (no cycles). Conditions: < <= > >= == !=, && ||, and "cond ? a : b" (nest with parentheses). A curve domain end may be an expression ("$x0 + 1").
Any text prop takes {{expr}} or {{expr | digits}} slots ("P {{$p | 1}} mW", "{{$on ? 'open' : 'shut'}}"); toneWhen: {when: "<expr>", then: "<tone>", else?: "<tone>"} switches a mark's tone each frame.

Syntax-only minimal spec (valid, not a finished explanation or a universal template):

```json
{"primitives":[{"type":"graph-nodes","id":"g","layout":"layered","nodes":[{"id":"a","label":"A"},{"id":"b","label":"B"}],"edges":[{"from":"a","to":"b"}]}]}
```

Each aporia_guide(topic="scenes.<representation>") lists relevant primitives and an API example. For exact property meanings and unabridged nested fields, read aporia_guide(topic="primitive.<type>"), such as primitive.grid or primitive.illustration.

## Representations

Choose by what must be understood, not by the topic. General rules:
- Show the mechanism: objects, their relationships, and a visible change. A table of arithmetic alone does not explain a transformation.
- Use consistent colors for mathematical roles, direct labels, clear hierarchy and deliberate whitespace, as in 3Blue1Brown visual explanations. Dark backgrounds alone do not provide this quality.
- Independent views occupy separate layout.regions (arrange row or column). Primitives otherwise share the entire canvas; coordinates do not create panels.
- A region's weight sets its share and a group nests regions the other way; without weights, text and tables take the height they need and plots share the rest, and a narrow row stacks on a phone.
- Inspect aporia_preview before showing a draft: initial/revealed states, narrow width and representative control values. Validation is not visual review.
- Choose by expressive fit: layers describe capabilities, not quality ranks or a requirement to exhaust canned scenes first.
- The real object before a metaphor.
- Expose only meaningful controls and readings; zero controls is valid and linked phenomena may need several inputs. Keep controls below the drawing.
- For an agreed prediction, record the person's words before revealing; a requested explanation needs no prediction gate.
- Provenance on every datum.

| Representation | Layer | When |
| --- | --- | --- |
| `graph` Coordinate plot | 1 | A quantity that changes with another. |
| `geometry` Geometry | 1 | Shapes, coordinates, mathematical arrays and geometric measures. |
| `simulation` Simulation | 1 | A process that unfolds over time; with `play` it visibly advances. |
| `structure` Relationship diagram | 1 | Relations, causes, arguments or dependencies. |
| `annotated_source` Annotated text | 1 | A text, a quotation or a ticket that must be read closely. |
| `program` Code and program state | 1 | A program's execution, analysis or transformation that must be followed. |
| `table` Table | 1 | A dataset or alternatives whose rows and columns are the actual object of comparison. |
| `space` 3D | 1 | An object in space: a molecule, a part, a structure. |
| `device` Authored SVG and assembled objects | 2 | A custom 2D composition of mathematical objects, diagrams, source material or articulated physical parts. |
| `timeline` Timeline | 1 | Facts or steps that matter by their order. |
| `sandbox` Sandbox | 3 | A responsive custom composition, linked SVG/canvas/3D views, direct manipulation or a simulation needing a program. |
| — | — | Nothing visual helps: no figure. |

## Library

Ready, structurally validated figures: aporia_show scene=<id> shows it with no composing. Use one only when its model and evidence fit the current question; inspect it for this use.

| scene | Title | Representation |
| --- | --- | --- |
| `before-after-table` | Before and after a change, with the provenance of each number | table |
| `code-search` | Binary search: the midpoint | program |
| `pendulum-sandbox` | Pendulum in a sandbox | sandbox |
| `quantity-curve` | Savings growing with compound interest | graph |
| `riemann-left` | Left Riemann sum | graph |
| `samples-with-provenance` | Three measurements with their provenance | table |
| `staged-pipeline` | From source code to a running program, stage by stage | structure |
| `water-molecule` | Water molecule in three dimensions | space |
