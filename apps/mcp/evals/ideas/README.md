# Visual explanation, interaction and conversational progression

Review date: 2026-10-22. Scope: MCP server, figure widget, scene-runtime,
scene-3d, shared guidance, examples, and the use cases in `idea/`.

Additional reproductions: [linked photonics and progressive MLIR](LINKED-FIGURES.md).

## Findings and changes

The original failure combined two independent views on one shared canvas.
The table and matrix heatmap were both valid primitives, but there was no
layout separation. Their pixels overlapped. The display gate now rejects
this class of composition and asks the composer to use separate regions.
This detects a specific structural defect; it cannot certify good taste or
whether a learner understands a figure.

The more general problem was choosing a representation that only names a
process. A box labeled "softmax" does not show vector similarity, just as
a box labeled "Sort" does not show why a query is slow. The gallery now
includes computed vector/weight/matrix views, SQL operation timings,
editable film tension, conversion counts, and a traced JavaScript loop.
The dependency graph remains a separate example for dependency questions.
Examples are illustrative models, not measured paper results or user data.

The older mocks are stronger references for concrete composition and
purposeful detail than the initial regression drafts. Reviewed references
include the case index and brief, knee articulation, photonics, compiler
transformation, SQL plans, film tension and argument structure. The knee's
organic contours, attached tissues, patellar path and ghost reference were
ported from the existing mock into a real sandbox. The old platform's
chat/panel shell, automatic tour, questions and explanatory paragraphs
were not transplanted into the figure widget. The resulting knee is still
an approximate teaching mechanism, not a validated biomechanical model.

The 3D engine now fits projected bounds instead of wasting space around a
bounding sphere, including narrow viewports. Three-point lighting makes
surfaces easier to inspect. Fixed-camera views still support picking and
leave page scrolling available. Authored piece drags update bounded model
parameters; the background still orbits. The widget renders navigation and
primary controls below the scene. No topic-specific objects or data were
added to the engine. The authored bridge was also corrected so cables meet
tower crossbars, hangers follow the curved deck and the load sits on it;
independent contact tests check those relations across the load range.

## Who chooses the next view

Aporia chooses the representation from the conversation. Attention's
example has six connected states: word, token, vector, space, weights,
matrices. The teacher changes `view` with `aporia_update set`; there is no
reader-facing representation picker. The same numbers and visual roles
continue across states. The angle control only appears where there is a
vector to explore. Token ids and low-dimensional coordinates are explicitly
invented; they are not tokenizer or embedding outputs from a trained model.
An embedding must not be silently equated with a projected query/key.

The distinction is between a teaching decision and an exploration action.
Moving a vector, changing a rectangle count, flexing a joint, comparing two
environments or stepping actual execution are reader actions. Selecting the
next pedagogical representation or a mode is Aporia's responsibility.
Clicking a stage does not demonstrate understanding. New conceptual
questions require their own prediction; a revealed figure must not silently
reuse an old prediction as evidence for a different question.

The five internal modes are learn, discover, create, build and diagnose.
The server infers a fallback from the initial goal; the agent checks intent
each conversational turn and records switches with the person's words and
reason. The server does not secretly observe raw chat turns. Explicitly
wanting to understand a paper starts learning; formulating hypotheses
moves to discovery. A temporary prerequisite gap can return to learning.
The transition guidance no longer forces a researcher back to studying
once their goal has changed. Progress is computed from recorded concepts,
evidence, hypotheses, requirements, symptoms or decisions, as appropriate.

The help ladder now includes a challenge direction: after an independent
justification or solution, change one dimension, reduce support, introduce
a counterexample or ask for transfer. Return one support when the person
struggles. This is an agent teaching policy supported by recorded evidence,
not an automatic psychometric assessment or universal user level.

## Interaction and persistence

Useful primary controls are visible below the drawing. No controls are
rendered for a static relation graph. Play is explicit time evolution or an
authored animation, not automatic traversal of every stepper. Keyboard
steps remain available. Optional `visibleAt` is a generic declarative
condition for a control, not a hardcoded attention rule.

Sandbox messages now support validated numeric parameter gestures. The
host accepts declared parameters, snaps/clamps their values and preserves
the prediction boundary. Async sandbox/3D loads keep the latest state,
theme and reveal. Sandbox content height adapts to its drawing rather than
leaving an empty fixed frame or hiding the controls. Stable element ids
preserve keyboard focus across redraws. SVG dragging uses the inverse SVG
screen transform, which remains correct with letterboxing.

A reopened figure uses the person's latest valid gesture. Partial narrated
sets merge with earlier values. `aporia_project` can return the exact saved
spec, trail and live state for editing in another conversation. Updates
keep the figure number, while earlier patched versions remain recoverable.
Camera orientation itself is not persisted as a cross-conversation pose.

## Inspection before delivery

`aporia_preview` returns an actual PNG without saving or publishing a card.
The guidance requires inspecting the image, improving the draft and
checking hidden/revealed states, themes, narrow widths and intermediate
values. WebGL and sandbox figures require inspection in the browser; the
SVG placeholder is not a preview of those engines. The new PNG renderer
and its WASM dependency are included in the packaged server.

The design guide adds a separate comprehension review: prior knowledge,
identifiable subject, one supported inference, agreement with the current
chat explanation, and a concrete next question. Reject simultaneous new
notations, unreadable labels, irrelevant controls, decorative movement,
clipping or unsupported fidelity. Necessary labels, units and source/code
excerpts stay in the figure; teaching paragraphs and questions stay in chat.
Authored text, fallback names, hints and accessible names follow the user's
language. System UI uses catalogs; English and Spanish catalogs are shipped.
Other locales need their own catalog for fully localized system UI.

## Reproduction and evidence

```sh
pnpm --filter @aporia/mcp build
pnpm --filter @aporia/mcp exec tsx scripts/eval-ideas.ts
pnpm --filter @aporia/mcp dev:host
```

Open the host with `?gallery=<absolute path to .tmp/ideas-gallery>`.
Attention's teacher-selected states are separately inspectable under
`.tmp/ideas-gallery/states`; this is a developer test gallery, not a
pedagogical picker inside the end-user figure.

When the local `idea/` folder is available, the harness inventories its source files. The reviewed workspace had seven. It submits
22 curated scene specs through the real MCP client/server transport. It
records refusals and checks prediction/reveal/update. Predictions are
explicitly synthetic test data in an isolated store. Attention's six states
also pass real update calls. This is a reproducible agent-authored corpus,
not a claim to have run a stochastic Claude benchmark or recreated every
case at publication quality. Submission counts include unchanged regression
reruns; they are not an honest measure of first-generation difficulty.

Browser captures cover the 22 cases in light/dark, desktop/390px, hidden and
revealed states (176 combinations), plus attention's six revealed states
in both themes and widths (24 combinations). Captures are under the ignored
`.tmp/ideas-gallery/screenshots` folder. Representative screenshots are
committed in `screenshots/`. Capturing is not equivalent to aesthetic approval;
review included rendered screenshots, individual complex states and
interactive checks, with revisions after failures were found.

Verified suites: core 307 tests, scene-runtime 553, scene-3d 148 and MCP 481, plus four bridge contact invariants.
The root test command also passed the 59 contract-codegen tests.
Types, lint, contracts, widget budget, server build, plugin packaging and
stdio/HTTP smoke flows were checked. These checks support implementation
correctness; they do not establish anatomical realism, paper replication,
universal accessibility or successful learning outcomes.

## Sources and boundaries

- [3Blue1Brown's author guidance](https://www.3blue1brown.com/about/): concrete
  examples, purposeful movement and agreement between narration and visual.
- [Attention lesson](https://www.3blue1brown.com/lessons/attention/): develop
  token/embedding representations before query/key and weight calculations;
  check its column-vector convention before borrowing notation.
- [Attention Is All You Need](https://arxiv.org/html/1706.03762v7): verify the
  scaled dot-product operation against the primary paper.
- [OpenStax joint anatomy](https://openstax.org/books/anatomy-and-physiology-2e/pages/9-6-anatomy-of-selected-synovial-joints):
  anatomical reference; the authored knee remains simplified.
- [Anatomy reference](https://skills.wheresryan.sh/anatomy): purposeful parts,
  camera, materials and inspection are useful; fixed part counts and
  decorative physical analogies are not universal requirements.

Research guidance now explicitly permits host image search and source-image
inspection where morphology matters, with attribution in chat. The sandbox
has no network and there is no arbitrary remote-image primitive. Do not
claim that a coarse rotatable object is a realistic organ, that the fixed
loop demo executes arbitrary submitted programs, or that a toy curve is a
named paper's experimental result. Scientific fidelity still requires the
actual source, data and a case-specific model.
