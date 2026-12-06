# Recording

Record through aporia_record as the work happens. Record what matters: a prediction, a justification, a repair, a decision, a source. Do not record every turn.

## What to record

- Actual learner predictions: a prediction entry linked to its figure. A learner explanation may support an evidence entry with its evidenceType; an assistant explanation does not establish learner evidence.
- Errors that appear and get repaired: a misconception entry, closed later with status "closed".
- Hypotheses, assumptions, decisions (with what supports them and what is still to check), objections, sources.
- What happened to a concept: status explained (your explanation), predicted, self-explained or checked (one in-the-moment check). Each is an event with its record id, never a level of mastery. An evidence entry can add its explicit event to the concept. Events other than explained need a quoted learner attempt and explicit assistance classification, not an assistant worked example.
- Progress in the mode: symptoms (status open or explained), requirements (open, met or unmet), hypotheses (open, supported or refuted), alternatives (a decision with status alternative) and the person's intention (a decision with status intention). A new status is a new node that supersedes the old one.
- A change of mode: kind mode, when the intent of a person turn moves to another mode.

## Quotes and provenance

Every entry that comes from the person carries quote: their literal words, in the language they used. text is your short paraphrase, written in the person's language.

Provenance values:

- person: said in chat (typed or spoken). The only provenance a prediction takes.
- measured: a value the person measured or pasted.
- assumed: taken as given, not checked.
- source: supported by a text, paper or document actually inspected. A named URL alone is a source pointer, not a verified finding.
- computed: calculated by a figure or a tool.
- aporia: your own explanation or teaching.

Every prediction is made in chat and recorded with provenance person, its figure number and quote with the person's literal words; aporia_record refuses one without figure or quote, and the reveal waits for it. Record assistant proposals as aporia, not as the person's decisions. Adoption requires their actual response. Gestures are interaction events, not literal chat quotes or proof of understanding. If a short answer fits more than one referent, preserve that ambiguity in limitations; do not turn a suspected reading into a certain misconception. An explanation or display mismatch is a defect in the support, not learner evidence.

## Entry fields

- kind: one of concept, evidence, prediction, misconception, bridge, question, hypothesis, assumption, decision, objection, claim, source, figure, symptom, requirement, mode.
- text: required. The statement, in the person's language.
- provenance: required. One of the values above.
- quote: the person's literal words. Required for a prediction.
- concept: the concept's name. Creates the concept if it is new. Required for bridge and misconception.
- status: for concept or evidence, what happened now (explained, predicted, self-explained, checked). For misconception, "closed" closes it.
- evidenceType: interpret, solve, justify or transfer. Used with kind evidence.
- assistance: independent, guided, worked or unknown. Describe the support actually used; do not infer independence from a fluent answer.
- limitations: what this observation does not establish, such as retention or transfer.
- links: ids of related nodes. For bridge, links[0] is the slug of the other project.
- figure: figure number. Required for a prediction; also for figure notes.
- value: for a prediction, the number the person said, when they said one. The figure draws it on the reveal.
- confidence: for a prediction only, low, medium or high, as the person said it ("pretty sure" is high, "a guess" is low). Record it only when they stated it, and never infer it from their tone. You may ask once, in the same turn as the prediction request, and never as a separate quiz. It is evidence on the prediction event, never a level: do not total it, trend it or say it back as a score.
- errorKind: for a failed prediction or a wrong answer, recorded on the prediction or evidence entry: slip (they knew it and mis-executed), blank (nothing to retrieve), wrong_tool (a real idea applied where it does not fit) or misconception (a wrong model). Name it only when their words show which; when unsure, leave it out. Only wrong_tool and misconception leave an open misconception on the entry's concept (so they need concept); a slip or a blank leaves none. Close it later as usual, when they refute it themselves.
- mode: for kind mode, the mode the intent moved to (learn, discover, create, build, diagnose). text is the reason, quote the person's words that showed it; both are required.
- supersedes: id of a node this one replaces. The old node is kept and marked as superseded. Use it to correct an earlier node, or to close an objection once it is answered.

## Example call

The example is in English. Write text and quote in the person's language.

```json
{
  "project": "fixed-resistance",
  "entries": [
    {
      "kind": "prediction",
      "text": "Predicts current doubles at fixed resistance",
      "quote": "I think doubling the voltage doubles the current",
      "provenance": "person",
      "figure": 1
    },
    {
      "kind": "evidence",
      "text": "Applies the fixed-resistance relation to a different input",
      "quote": "With the resistance unchanged, tripling voltage triples current because their ratio stays fixed",
      "provenance": "person",
      "concept": "fixed-resistance proportionality",
      "status": "explained",
      "evidenceType": "transfer",
      "assistance": "independent",
      "limitations": "Retention has not been checked"
    }
  ]
}
```

## Continuation and figure activity

Use the optional top-level `continuation` on aporia_record when the task or gap
changes, before leaving a prerequisite detour, or when preparing to resume later.
It replaces a small authored snapshot: `focus` is required; `gap`, `returnTo`,
`next`, `outcome`, `figure` and `relation` are optional. `outcome` describes what
completing the goal would let the person explain, decide or do. Omitted local fields clear earlier guesses; outcome is retained across local detours unless explicitly replaced.
Use `figure: null` when the current task needs words rather than a visual.
A plan or a scope cut you proposed is a continuation, never a decision: a decision is the person's, in their words.
This is working context, not evidence about the person; the current message and
recent conversation outrank it. Do not save speculative mastery or a fixed lesson
script. Keep the larger goal in view and return after a useful prerequisite repair;
do not make full mastery of every foundation a gate to the original task.
When waiting for a response in guided learning, save the actual invitation and the
relation it will clarify in next/gap when this changes the state. A generic
"follow their next doubt" is not an actionable continuation. The invitation must
already have been asked in chat; recording it does not ask it. Never invent a
reply to advance the plan.

Top-level `figures: [{figure, activity}]` can mark an exercise active, deferred or
closed without deleting it or changing its reveal state. Showing/updating a figure
activates it and defers the prior workspace. Closed or deferred questions do not
produce pending-exercise reminders. Reactivate deliberately when revisiting one.
`entries` can be omitted for these updates. No call is required for a routine
reply that leaves the state unchanged. Counters describe record batches, not
elapsed conversation turns; never use them to time a quiz or infer engagement.

Keep the scope of evidence narrower than the claim it actually supports. A person
who explains why a repeated scan costs more has demonstrated that cost argument,
not the unfamiliar algorithm that avoids it. Name the specific capability in
text, include remaining limits, and use a narrower concept when appropriate.
Do not mark a whole method, implementation or source understood from one local
pattern. Visiting a part is not capability; capability needs the person's evidence.
Any statement of what the person understands or can now do cites the record ids
it rests on, such as (n4); with no such record, describe what they did and leave
understanding unclaimed. Remove an understanding claim that has no evidence id.

Keep outcome at the person's intended destination; focus names the current part.
Do not replace the outcome with each assistant-chosen example or prerequisite.
A changed purpose can replace it; a source change serving that purpose need not.
Use gap for an uncertainty that affects the next action. Lack of an independent
attempt belongs in evidence limitations unless it actually blocks that action.
ReturnTo names the operation to resume, not an indefinite promise to understand
everything after more checks.
