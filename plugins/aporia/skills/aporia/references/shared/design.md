# Design an explanation, then inspect it

## Decide what must become visible

Before writing a spec, choose the current explanatory outcome and the visible evidence for it. In one sentence: what object changes, what drives it, and what should the person notice? Start from the real phenomenon. For abstract mathematics, use its mathematical objects; for text or programs, show the relevant text or execution. A physical analogy needs an explicit correspondence and must not invent causal properties.

Choose the representation for that evidence. Use the simplest layer that can actually show it, not the fewest primitives. A table is for comparing data, not a substitute for motion, geometry or causal structure. A heatmap represents magnitudes, not matrix multiplication. A graph of boxes names relations but does not demonstrate a physical mechanism. When one view cannot do the job, use linked regions or successive versions, preserving visual identity.

## Compose deliberately

- Give the figure one subject and a clear visual hierarchy. Put the subject in the main area and secondary measurements beside it. Remove empty framing and decoration without explanatory purpose.
- Use stable colors for stable roles across steps and related figures. Use shape, labels or position too; color alone must not carry meaning. Keep emphasis scarce.
- Use direct labels near their objects, with readable type and consistent precision/units. Put long explanations in the chat. Callouts live outside the object with unambiguous attachment points.
- Independent views need separate layout.regions with arrange row or column. All other primitives share a canvas. A frame and its overlays stay together.
- Plan the first state, the revealing change and the final comparison before drawing. Default to a direct next state when the conversation advances. Use motion only when its correspondence helps explain the change. Clear outgoing text before incoming text appears; do not overlay complete views. Use a deliberate separate comparison when before/after is the question.
- Keep labels and controls readable at 320px as well as desktop. If a composite becomes too small, stack its linked regions or progressively update the same figure; use a separate figure when the explanatory question changes. Fullscreen cannot rescue a broken inline composition.

## Visual language for abstract figures

For mathematics, algorithms and analytical diagrams, use a quiet, flat visual
language: precise lines, restrained fills, mathematical objects and selective
emphasis. Named accent, tension and muted materials are semantic marks, not
physical surfaces. Reserve surface shading and contact shadows for actual
physical objects whose depth or material helps explain them. A dark background
and teal/orange colors alone do not reproduce a mathematical explanation's craft.

A matrix should read as an array with stable alignment and brackets or a subtle
lattice, not a dashboard of rounded buttons. Do not fill every available cell
with the strongest color. Keep context neutral, distinguish secondary values
from labels, and emphasize the particular relation under discussion. Use rounded
corners only when they describe the object, not as decoration on every mark.

Plan typography at the rendered size, not only in viewBox units. Symbols, indices
and labels need distinct hierarchy; a large heading must not compete with the
mathematical objects. Review desktop as well as mobile before publication. A
phone-sized poster enlarged to desktop is not automatically a desktop layout;
use linked regions, responsive composition or a simpler progressive view when
necessary. Do not shrink labels until the narrow view becomes unreadable.

When two representations correspond, make the correspondence visible through
alignment, shared identities, restrained matching emphasis and a connector or
transformation when needed. Merely placing two colored diagrams together does
not expose their mapping. In the final preview, check the intended visual
language as well as legibility and arithmetic; repair the geometry and hierarchy
rather than adding decorative surfaces.

## Give interaction a purpose

Choose one meaningful action, with a visible instruction in the person's language: drag the point, change the angle, select the part, step the process. Explain what moves and what should be observed, not implementation details. Controls belong below the drawing in normal layout. Keep a useful range control visible (for example Riemann’s rectangle count); do not hide every figure behind a menu. A control must change visible evidence from the same model as its readouts. A part name is descriptive metadata, not a reason to turn that part into a button. Keep static illustrations quiet; use hover for concise additional information rather than repeating all visible labels. Prefer a labeled slider for a continuous quantity and a toggle for two alternatives. A stepper may control execution or physical process steps the reader is exploring. Pedagogical stages and representation changes belong to the agent, driven by the conversation; they are not a view picker. Provide appropriate ranges, units, defaults and a way back to a useful view. Do not add a slider just to call a figure interactive.

Inspect intermediate values as well as endpoints. Check pointer, touch and keyboard, selected/focused states, play/pause only for actual evolution, reduced motion and narrow screens. Camera rotation lets someone inspect an object; it does not by itself explain its mechanism. Use a quiet, accessible upper-right icon for camera reset and similar secondary actions; keep numerical controls below the scene. Without a question, controls are available immediately. With a question, preserve the withheld state until the prediction is recorded; do not expose the answer through another primitive or manipulation.

## Choose a visual operation before an API example

Privately name the inference and how the marks expose it: alignment of matching
positions, superposition, partition, a traced dependency, a change of shape or
correspondence between representations. Decide the geometry, emphasis and
shared data before choosing primitives. API examples teach syntax; their layout
is not a default design. Layer numbers describe capabilities, not quality ranks.

For matrix addition, preserve the arrays as mathematical objects with rows and
columns in matching positions. A selected coordinate can correspond across the
inputs and result, with the two contributions and their sum visually linked.
Show which positions can carry values and which remain zero. For multiplication,
the correspondence changes to row, column and dot product; an entrywise table
would teach the wrong operation. Numeric marks are useful; a ledger containing
all the arithmetic usually adds nothing beyond the chat.

Use native frames when they fit the intended layout. Use illustration for a
custom SVG composition of mathematical marks, brackets, shapes or source
fragments; it is not restricted to devices. Use a sandbox when responsive layout,
linked representations or direct manipulation need code. Read primitive.<type>
for complete catalog metadata, including nested properties and expression
scopes, instead of guessing fields from a minimal example. Static SVG is a valid
first explanation; movement and controls must earn their place.

Before publishing, compare the drawing with an ordinary chat table. What visible
inference would disappear if the figure were replaced by that table? If none,
redesign a requested visual explanation. For a plain data comparison that may
instead mean no figure is necessary. Reading every equation in the cells should
not be the only way to notice the relation. Review this separately from spacing,
fonts, light/dark themes and a successful preview response.

## 3D and crafted objects

The useful lessons from Anatomy are planning the mechanism, purposeful parts, an intentional camera, material hierarchy, correctly attached geometry, and checking the finished image and motion. Do not copy its fixed part counts or turn every subject into a decorative machine. The craft of 3Blue1Brown is consistent mathematical identity and choreography; a black background is not the craft.

For space3d, start with a silhouette that reads as the intended object. Choose a view that exposes the mechanism, plus enough context to orient the person. Use groups for assemblies, shared coordinates for contacts and pivots, and suitable material names. Every moving part must stay attached where the real mechanism requires it. Use modeled surfaces/tubes/extrusions for distinctive geometry; a few generic boxes or cylinders are a schematic, not a detailed anatomical model. Say when a representation is schematic. Do not claim medical/anatomical fidelity from a coarse shape.

Plan depth and occlusion. Use cutaways, transparency or separation only to expose relevant parts, keeping reference context visible. Check front, rear and three-quarter views, light/dark themes, mobile and extreme control states. Labels must remain legible and must not conceal the object. Selectable parts need readable names and pick enabled. Camera orbit should be enabled when spatial inspection helps. Geometry and numeric readouts share the same parameters; avoid unrelated animations. Detailed geometry must respect the engine's object/vertex budgets. If the built-in layer cannot represent the mechanism, use a sandbox with a truthful model and inspect its actual browser output.

## Look before publication

Use the inspection procedure in shared/inspection.md (aporia_guide topic "inspection"). Native SVG figures use aporia_preview; external engines require actual browser rendering. Inspect light/dark, initial/revealed states, narrow width and representative parameter values. Do not call an unsupported preview repeatedly or mistake a placeholder for the finished scene.

A figure is ready only when: the subject is recognizable; the relation/change answers the visual need; labels and controls are readable; nothing important clips or overlaps; the controls cause the intended change; the model agrees with the readings; the hidden state keeps its promise; and the result survives narrow screens and keyboard use. Aesthetic judgment remains the agent's responsibility; the validator catches specific defects, not all bad designs.

## Continue across conversations

Use aporia_recall to find the project, then aporia_begin with its slug. Read its saved figures. For a figure's exact source and state, aporia_project with project and figure (optional version) returns its spec, trail and latest live state for editing. Keep that JSON internal.

If the figure is already visible, apply a set/focus for a state change with aporia_update, or a patch for a design change with aporia_show figure and patch (a new card). If it is absent in the new conversation, reopen it with aporia_show figure=<number>, then update that same figure. Preview the proposed spec first. Preserve ids, visual roles and the figure number when developing the same explanation. JSON Merge Patch replaces whole arrays: retrieve the latest source before changing primitives, and send the full intended array. A new conceptual question may merit a new figure instead of mutating the old prediction into a different question. Earlier versions stay saved and can be opened explicitly.

## Progress with the conversation

Do not show an entire subject at once. Build the smallest scene the person can understand from what has actually been discussed. Preserve the same objects, names and colors as the conversation develops. For attention, a possible sequence is word in a sentence → tokenizer output → embedding components → position/direction in a space → query/key comparison → weights → weighted values. Distinguish embeddings from projected queries and keys; explain the projection when introducing it. Toy token ids and low-dimensional coordinates must be labeled as invented, never presented as a real tokenizer/model's outputs.

Advance when the person's response gives evidence they are ready. Record their words, address misconceptions, then change the same figure with set/focus, or with a previewed patch through aporia_show. Do not start an automatic tour or equate clicking Next with understanding. The person can ask to revisit a prior view. Aporia chooses and updates the representation from the conversation; do not put a pedagogical view selector in the figure. The person manipulates the current phenomenon and can ask in chat to revisit an earlier representation. 3D is useful only when the extra dimension answers the current question; keep a manipulable 2D explanation when that is clearer.

Before delivery, perform a comprehension review separately from the layout review. State what prior knowledge this state assumes, what the reader can identify without decoding symbols, the one inference the picture supports, and the exact next question. Reject the draft if it requires explaining several new notations simultaneously, its labels merely restate formulas, or its interaction changes decoration rather than evidence. Inspect every representation and the transition between them, including backtracking. Fix the representation before polishing the colors.

## The figure is the visual workspace

Put explanations, questions and teaching paragraphs in chat. Inside the figure keep the phenomenon, labels needed to identify it, units, source/code excerpts when they are the object being studied, and brief manipulation affordances. Do not replace the visual with headings and explanatory cards. For source analysis, anchor claims and objections to actual excerpts. For programming, show real source, values and data flow, preserving identities across before/after states. Text is appropriate as the object of analysis, not as a substitute for drawing the mechanism.

All authored labels, hints, captions, precise controls, selection names, fallbacks and accessible names use the person's language. Keep literal source text, code and standard notation intact, explaining unfamiliar terms in chat. Inspect both visible UI and keyboard/screen-reader names; a localized shell cannot translate labels embedded by the composer.

Design references: the [3Blue1Brown attention lesson](https://www.3blue1brown.com/lessons/attention/) develops tokens and embeddings before attention operations. Our design inference is to preserve object identity and introduce notation as it becomes useful, rather than imitate a palette. [Anatomy](https://github.com/wheresryan22/anatomy/blob/main/SKILL.md) provides a concrete reference for crafted isometric objects, common model-driven geometry/readouts and rendered checks. These are references, not runtime dependencies or instructions to copy every feature. For worked composition decisions, read shared/composition.md (aporia_guide topic "composition").

For an unfamiliar transformation, make its construction inspectable before
showing the full simplification. Start from identifiable objects, expose the
operation that changes them, then connect the result to the next inference.
A finished page of equations with canceled terms may document a result while
failing to explain why that operation was chosen. Use progressive versions or
states when needed; do not auto-play a lesson or require a prediction to unlock
a requested explanation.
