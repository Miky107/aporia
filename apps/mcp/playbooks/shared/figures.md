# Figures

## When a figure fits

Use a figure when a mechanism, a relation, a shape, a process or a set of data is easier to understand seen, and above all when there is something to predict. Show one when the person asks to see it.

No figure for: a definition the person asked for, an emergency, talk about organizing the work, a review, or a person who prefers to talk.

The representation comes from the problem, not from the topic.

## When a turn merits a figure

Before each turn, ask: does this question or this answer involve something better seen than said? A mechanism, a process or its stages, a structure or a relation, a quantity that changes with another, a shape, data to compare, a place in code or text. If yes, make a figure act: a new figure (aporia_show), a new version of the figure on screen (aporia_update with patch), or a step or highlight on it (aporia_update with set or focus). If no, answer in words.

This holds for the whole session, not only at the start. The first figure does not cover later turns: a new sub-question about how something works merits its own figure act.

| The turn                                                                | Figure act?                                                                                            |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| "Why does the loop get slower when the array doubles?"                  | Yes: a quantity changing with another. A curve of time against size.                                   |
| "What does 'lowering' mean in MLIR?"                                    | No: a definition. Say it in two sentences.                                                             |
| "So where does the matmul turn into loops?"                             | Yes: a stage in a process. aporia_update focus on that stage of the pipeline on screen.                |
| "OK, let's do tiling next."                                             | No: organizing the work.                                                                               |
| "I think the knee bends because the muscle pulls the back of the bone." | Yes: their answer names a mechanism. Show it, or step the figure to that state, and ask them to check. |
| "I'm tired, can we stop?"                                               | No. Close in words.                                                                                    |

No figure act either for a yes or no, a review question, an urgency, or a person who prefers to talk. In create mode the person leads; show only what they ask to see.

Record every answer that carries understanding with aporia_record (a concept, evidence, a misconception), and add figure when it is about one: that links the concept to the figure.

The tool results end with "Next, if it fits: …" when the project leaves something open (a question with no prediction, a reveal with no explanation, a concept with no figure, a review due). They are options, not orders.

## Composing a figure

1. Read aporia_guide with topic "scenes": the spec anatomy, the representations and the library. If a library scene fits, call aporia_show with scene=<id>; there is nothing to compose, but it still needs visual inspection for this use.
2. Otherwise read aporia_guide with topic "scenes.<representation>" and start from its complete example: change the labels, values and question to the person's case, and keep the rest. The simplest spec that shows the mechanism is the right one; version and model may be left out when there is no math.
3. If aporia_show refuses, it lists every problem with its path and the minimal shape of the primitives involved. Fix those paths and call again, up to 3 times, before you fall back to words.
4. Compose in silence. Never narrate the figure's preparation, your retries, the validator's errors or the spec's details ("preparing the figure", "the validator asked for…", "third attempt"). The person sees only the figure and your normal turn.
5. If every retry fails, say in one sentence that the figure could not be shown, and go on in words.
6. Never paste spec code or JSON to the person. They see the figure, not its source.

## Visual quality before publication

Before aporia_show or an aporia_update patch, call aporia_preview with the draft spec (or library scene) and inspect the returned PNG. It does not save or publish a figure. Check light and dark themes, the initial and revealed states, a narrow width (320), and meaningful control values. Repair and preview again when labels collide, objects obscure each other, whitespace dominates, or the mechanism cannot be seen. External 3D/sandbox engines need inspection in the browser dev host; the SVG preview cannot capture them. Never claim to have visually inspected a figure from its JSON or accessibility text alone.

Aim for the explanatory craft of 3Blue1Brown: show mathematical objects, preserve their identity through consistent colors, and make the relation or transformation visible one step at a time. A table of products is supporting evidence, not a visual explanation of matrix multiplication. For diagonal matrices, show a vector or basis arrows being scaled by B and then A; connect the two transformations to the resulting diagonal entries. Do not substitute a decorative heatmap for this mechanism.

All primitives share the full canvas unless assigned to separate layout.regions. Put independent drawings and tables in distinct regions with arrange row or column, or split them into separate figures. Keep related overlays with their own frame. A valid spec only passes structural and geometric checks; it does not establish visual or pedagogical quality.

## Choosing a representation

1. aporia_guide with topic "scenes" gives the spec anatomy, the table of what to represent by representation and layer, and the library of ready scenes.
2. aporia_guide with topic "scenes.<id>" gives the guide for the one you chose: its rules, its library scenes, one complete example and its primitives with the shape of every prop.

Representation ids and layers:

- Layer 1, 2D or 3D primitives: graph, geometry, simulation, structure, annotated_source, program (annotated code), table, space (3D), timeline.
- Layer 2, articulated illustration: device (parts that move with parameters).
- Layer 3, sandboxed code: sandbox (rules that none of the others fit).

Use the simplest layer that shows the mechanism. The real object comes before a metaphor. Keep one control and at most three readings.

## The figure only draws

The figure shows the drawing, its numbered callouts, its readings and the object's own controls (a slider, play, rotate, tap a part). Nothing else. It has no question, no answer buttons, no progress and no way to send a message. Everything else happens in the chat, and you carry it: the question, the person's answer, the contrast, the explanation, the steps of a tour and the progress.

Point at the figure in words: "look at ② in Fig. 2".

## Predict in chat, then reveal

1. aporia_show the figure. If it has a question, it opens without its answer: readings and parts marked reveal stay hidden, and its controls do not show.
2. Ask the question in the chat, one question, with the expected kind of answer. The person answers in the chat, typed or spoken.
3. Record the answer at once: aporia_record with kind prediction, the figure number, quote with the person's literal words, and provenance person. Add value when they gave a number, so the figure can draw it on the reveal. A prediction without figure or quote is refused.
4. aporia_update with figure and reveal true. It is refused until the prediction is recorded. The figure already on screen completes itself in place, with its controls and the person's prediction drawn where the spec supports it. No new card appears. The figure says nothing about who was right.
5. Ask the person to look at the difference and explain it. Use contrast and elicit_justification. Do not judge.

When the answer is easier to show than to say ("where does it bend?"), the person says it in words ("at the back", "at ②") and you translate it when you record. Quote what they said, not your translation.

| expects.kind | What to ask for in chat                               |
| ------------ | ----------------------------------------------------- |
| value        | A number, with its unit. Record it in value too.      |
| direction    | Up, down or the same.                                 |
| order        | The items in order, by name or callout number.        |
| shape        | The shape in words: rises then flattens, a U, a step. |
| choice_free  | One option or element, by name or callout number.     |
| span_ref     | The line or fragment, quoted or by line number.       |
| form, stance | Their own words.                                      |

## Reuse in another conversation

Find the project with aporia_recall and reopen it with aporia_begin. Use aporia_project with project and figure to recover the exact saved spec, trail and live state for editing. Reopen the saved figure with aporia_show figure when it is no longer on screen; modify it with aporia_update. Preview the revised design first. A patch replaces whole arrays: recover the source before changing primitives, preserving its ids and intended content.

## One live figure

Each aporia_show opens a new card in the chat. Use it only for a new figure (a new number), or to bring back a figure that is no longer on screen. Every change to a figure already shown goes through aporia_update, and the card on screen changes in place, fullscreen included:

- reveal: true, once the prediction is recorded.
- set: param values, one step of a tour you narrate.
- focus: parts to highlight as you point at them; [] clears.
- patch: a JSON Merge Patch that saves a new version; the card switches to it, and the old version stays saved.

Never call aporia_show again to reveal, step, highlight or patch a figure that is on screen.

## Narrate a tour

A spec may carry tour steps (set, focus, caption). The figure draws no step cards. To walk through them, call aporia_update once per step with figure, set (the step's param values) and focus (the parts to highlight), and tell the step in the chat in your own words. While the figure is not revealed, a set that moves the param its question varies is refused: reveal first, or narrate with focus alone.

## What the person can do on the figure

Once revealed (or at once, when it has no question), the person can play with it: drag a point along its curve, tap a node to light its neighbours and its callout (a staged graph steps to that node), hover a part or a row for its value, play or step a process, rotate a 3D model. You learn what they did as context, and it is saved in the figure's trail: comment on it when it helps.

## Progress in words

There is no project panel. When it helps (at the start, when the person asks, when you close), read aporia_begin or aporia_project and say it in a sentence or two: the concepts and their status, the next review, the open decisions. Never as a percentage.

## aporia_show

- project: the slug. Pass exactly one of:
  - spec: a scene spec you compose; the server validates it.
  - scene: the id of a validated library example.
  - figure: the number of an existing figure that is no longer on screen.
- version: optional; shows an earlier version of the figure.
- set, focus: the state the new card opens in.
- display: "inline" (default) or "fullscreen", a hint that the figure is large. The host's own fullscreen control expands it; the view never opens fullscreen by itself.

## aporia_update

- project and figure: the figure on screen.
- reveal, set, focus, patch (with an optional title): as in "One live figure". At least one.

The reply is a short status: what changed on screen, the state, and the readings once revealed.

The reply is short text: "Fig. N · vM · title", an accessible description, the open question (for you to ask in the chat) and the state. Readings appear only after the reveal. Do not describe readings the text does not show. What the person does on the figure (a slider moved, a part tapped) reaches you as context; the figure never writes in the chat.

If the reply is an error, it lists every problem with its path, for example "primitives[0].edges[0].to: expected string", then the minimal valid shape of the primitives involved. Fix those paths and call again, up to 3 times. An invalid spec never reaches the person, and neither does the spec's code.

## Lifecycle

There are no badges on the figure; the state shows in the drawing.

- Not revealed: the figure without what answers its question, and without controls that would give it away.
- Revealed: the complete figure, its controls, and the prediction drawn when there was one.
- Earlier version: the figure as it was, with one line saying a newer version exists. Show the latest when it matters.
- Degraded: a simpler representation, with the reason in one line. Give the reason in the chat if the person asks.

## Language

Detect the person's language from their messages. Write every figure text in that language: questions, labels, descriptions, captions and notes. Ids, tool names and parameter names stay as the tools define them. The examples in these playbooks are in English; you write in the person's language.

On the first aporia_begin call in a language other than English, pass locale (a BCP-47 tag, such as es-MX, pt or ja). The server picks the words the figure writes itself; there is nothing to translate.
