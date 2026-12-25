# Figures

## When a figure fits

Use a figure when a mechanism, a relation, a shape, a process or a set of data is easier to understand seen. A prediction can be useful when agreed; it is not a prerequisite for a visual explanation. Show one when the person asks to see it.

Use words for a simple definition, organizing work, or a person who prefers to talk. An explicit request to see a visual takes precedence over those defaults. Emergencies need immediate help, not a figure or a prediction exercise.

The representation comes from the problem, not from the topic.

## When a turn merits a figure

Before each turn, ask: does this question or this answer involve something better seen than said? A mechanism, a process or its stages, a structure or a relation, a quantity that changes with another, a shape, data to compare, a place in code or text. If yes, inspect whether the current view already exposes the needed relation. Reuse it when it does; otherwise choose a new figure, a versioned patch, authored presentation or parameter change. A highlight is useful only when the relevant marks already exist. If the relation is better expressed verbally, answer in words.

This holds for the whole session, not only at the start. Check whether the current
figure still supports each new sub-question; update it when the required relation
is missing instead of assuming the first figure covers the rest of the session.
One live figure means a continuing workspace, not a fixed primitive or layout.
Change its representation when the question changes from dependencies to values,
costs or selection. Keep the relevant identities and data; a pipeline with a new
highlight does not show why an alternative became cheaper. For a cost comparison,
make the quantities and changed ordering visible, with computed values tied to
the same alternatives. Explain the change in chat rather than packing prose into boxes.

Choose the figure act while choosing the next learning move, before writing the
next question. Match the exact quantity and independent variable the person will
inspect, not merely the topic. If the example changes, update its values and
labels together before asking about it. Identify the object or relation the person must inspect and check
whether it is actually visible in the current figure. If it is already visible
in an inspected state, point to it without an unnecessary tool call. If the
relation or example has changed, use aporia_update (presentation, set or focus),
patch the drawing with aporia_show figure and patch (a new card), or show a new
figure when the question needs a different composition.
Retrieve a saved figure before editing when its source is no longer in context.
An old arithmetic table does not support a new geometric question merely because
both concern the same topic. Equations and code blocks in chat may explain the
drawing, but do not constitute a figure update.

For example, when a condition selects positions, show those positions and their
coordinate convention; when values change within a fixed pattern, preserve the
pattern visibly; when comparing structures, align or overlay their support.
Keep the display tied to the current gap instead of introducing the next
abstraction through notation alone. This is evidence selection, not a quota of
figures per turn: a definition, a verbal reflection or a preference for words can
remain in chat. A highlight is sufficient only if it exposes the needed relation.
Focus changes emphasis on existing objects; it does not add coordinates, traces,
connections or a new representation. If explaining a new mechanism needs those,
change the geometry, parameters or authored presentation instead. Successful
focus persistence alone does not prove that the visual explanation advanced.

| The turn                                                                | Figure act?                                                                                                     |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| "Why does the loop get slower when the array doubles?"                  | Yes: a quantity changing with another. A curve of time against size.                                            |
| "What does 'variable' mean in programming?"                             | No: a definition. Say it in two sentences.                                                                      |
| "Where does this operation change the output?"                          | Yes: show the operation, its inputs and the changed output; highlighting a pipeline node alone is insufficient. |
| "OK, let's compare the alternatives next."                              | No: organizing the work.                                                                                        |
| "I think the knee bends because the muscle pulls the back of the bone." | Yes: their answer names a mechanism. Show it, or step the figure to that state, and ask them to check.          |
| "I'm tired, can we stop?"                                               | No. Close in words.                                                                                             |

A standalone yes/no answer, a verbal review question or an urgency may need no figure. A tentative answer about a mechanism still needs visible evidence when that is the unresolved gap. Respect a preference to talk. In creative work, support the person's stated intention; propose a visual when it would help and produce requested drafts or alternatives.

Record meaningful changes in understanding with aporia_record, including assistance and limits; do not record every reply. Add figure when the evidence concerns one.

The tool results end with "Next, if it fits: …" when the project leaves something open (a question with no prediction, a reveal with no explanation, a concept with no figure). They are options, not orders.

## Orca native chat

One figure per `aporia_show`. Orca usually draws the Aporia card itself, so
never add a copy of your own. When the local shell has `ORCA_CHAT_SCRATCH_DIR`,
after `aporia_show`, or after an update that changes what the learner needs to
see, run the installed Aporia bundle's
`server/launch.sh --orca-visual PROJECT FIGURE` in that shell. In a source
checkout use `node apps/mcp/dist/main.js --orca-visual PROJECT FIGURE`
after building the widget and server. Use the same `APORIA_HOME` as the connected
server. The command decides whether a copy is needed:

- It prints `::orca-visual{...}`: no card was drawn. Copy the directive on its own
  line in your reply.
- It prints `No copy published`: the card is on screen. Add no directive and do
  not mention the command. If this chat has no card for the figure yet (a resumed
  project), call `aporia_show` with `figure`. Add `--copy` only when the person
  cannot see the card or asks for a separate copy.

In a published copy, native 2D figures open at the saved state in the Aporia
viewer with local controls. Reader changes stay inside the copy. Preserve
prediction withholding and run the command again after a server-side reveal or
update. If an external engine is required, say that this scene needs an MCP Apps
host for interactive playback.
If the export cannot be rendered, state that before referring to the figure.

## Authoring on demand

For scene assembly, library use and progressive figure edits, read [authoring](authoring.md) (aporia_guide topic "authoring"). Load the chosen representation and primitive guides only when composing with them.
