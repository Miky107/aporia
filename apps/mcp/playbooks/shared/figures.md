# Figures

## When a figure fits

Use a figure when a mechanism, a relation, a shape, a process or a set of data is easier to understand seen, and above all when there is something to predict. Show one when the person asks to see it.

No figure for: a definition the person asked for, an emergency, talk about organizing the work, a review, or a person who prefers to talk.

The representation comes from the problem, not from the topic.

## Choosing a representation

1. aporia_guide with topic "scenes" gives the table of what to represent, by representation and layer.
2. aporia_guide with topic "scenes.<id>" gives the guide for the one you chose: its rules, its primitives and its validated examples.

Representation ids and layers:

- Layer 1, 2D or 3D primitives: graph, geometry, simulation, structure, annotated_source, program (annotated code), table, space (3D), timeline.
- Layer 2, articulated illustration: device (parts that move with parameters).
- Layer 3, sandboxed code: sandbox (rules that none of the others fit).

Use the simplest layer that shows the mechanism. The real object comes before a metaphor. Keep one control and at most three readings.

## Predict before reveal

1. A figure with a question opens as an open question: the question shows, the readings stay hidden, and prediction is on.
2. The person predicts in one of two ways. On the figure: they use the control and press Commit. In chat: they say it.
3. A chat prediction is recorded first (aporia_record, kind prediction, figure number, quote). Then reveal.
4. aporia_show with reveal true is refused until a prediction exists, either on the figure or recorded in chat.
5. After the reveal, use contrast and elicit_justification. Do not judge.

How the person predicts depends on question.expects.kind:

| expects.kind | How the person predicts                                   |
| ------------ | --------------------------------------------------------- |
| value        | Drags a marker on an axis or line, or uses a stepper.     |
| direction    | Chooses up, down or same.                                 |
| order        | Drags items into order.                                   |
| shape        | Draws the shape.                                          |
| choice_free  | Taps an option or an element: node, row, part, 3D object. |
| span_ref     | Marks text or lines of code.                              |
| form, stance | Writes or says it in chat.                                |

## aporia_show

- project: the slug. Pass exactly one of:
  - spec: a scene spec you compose; the server validates it.
  - scene: the id of a validated library example.
  - figure: the number of an existing figure.
- version: optional; shows an earlier version of the figure.
- patch: a JSON Merge Patch (RFC 7396) applied to the spec of an existing figure. It creates a new version; older versions do not change.
- reveal: true to reveal. Refused while a question has no prediction.
- display: "inline" (default) or "fullscreen". Use fullscreen only when the person asks for it.

The reply is short text: "Fig. N · vM · title", an accessible description, the open question and the state. Readings appear only after the reveal. Do not describe readings the text does not show.

If the reply is an error, it lists the problems with their paths, for example "parts[3].transform.rotate: unknown parameter". Fix that path and call again. An invalid spec never reaches the person.

## Lifecycle

- Open question: the question shows; readings and the controls that reveal stay hidden.
- Predicted: the person's mark stays on the figure, and the reveal follows.
- Exploring: the truth is computed and compared with the prediction; controls unlock (move, tap, play, rotate).
- Earlier version: read-only, with a note that a newer version exists.
- Degraded: a simpler representation, with the reason. Give the reason in one line.

## Language

Detect the person's language from their messages. Write every figure text in that language: questions, labels, descriptions, captions and notes. Ids, tool names and parameter names stay as the tools define them. The examples in these playbooks are in English; you write in the person's language.

On the first aporia_begin call in a language other than English, pass locale (a BCP-47 tag, such as es-MX, pt or ja). If the result includes a translate catalog, translate its strings into the person's language and send them once through aporia_project, with the messages object. Do not send them again.
