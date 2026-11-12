# Inspect the explanation before delivery

Use this for a new composition, a structural patch or a newly introduced state
outside the inspected range. Reuse inspection evidence for unchanged geometry;
do not render identical screenshots every conversational turn.

## Choose an inspection route that exists

- Native SVG: call aporia_preview with the draft spec or library scene. Inspect
  the returned pixels, not just its description. Preview is private and saves
  nothing. Test initial/revealed states using the preview tool's `revealed` option.
- WebGL or sandbox: aporia_preview cannot render these engines. Use the host's
  actual browser or artifact preview. In a development checkout, the repository
  dev host is one option; an installed plugin does not imply that host exists.
  Load the same scene and parameters the final figure will use.
- If the host cannot render the required engine privately, do not fabricate an
  inspection or repeatedly call an unsupported preview. Prefer an inspectable,
  faithful representation for the current question. If that cannot show the
  mechanism, explain the concrete limitation and offer a sourced visual or
  simpler supported view. Never call an unrendered draft visually verified.

## Check the delivered explanation

Compare the requested outcome with what the reply or artifact actually develops.
For an implementation account, can the reader follow a worked input through the
source-specific state changes and see why each core operation is needed? Merely
naming the operations or explaining general background does not establish that.
Check the current segment for guided work and the requested scope for a complete
standalone account. A file, headings or citations alone do not prove completion.
When this check fails, revise the actual explanation before delivery. If evidence
or access prevents completing part of the request, identify that part explicitly;
do not record it as covered or label the whole artifact complete.

## Check meaning separately from appearance

First check the actual visual argument: point to the marks or spatial relation
that answers the request. If the preview merely lists calculations that could
be pasted into chat, redesign it before checking typography. A readable table
can still be the wrong figure. For mathematical arrays, check preserved row/column
positions and correspondence across views, not only correct printed arithmetic.

Distinguish inspecting a result from explaining how it was obtained. For a method
question, identify the visible input, operation and resulting change; a readable
classification or transformed listing alone cannot supply that construction.
Review the semantic scope again when the question changes, even if the spec hash
does not. A review that established legible result labels is not evidence that
the same view explains their derivation. Fix the missing visual relation before
adding typography, controls or a more elaborate review claim.

Before polishing, identify what the person already knows, what is new in this
state, and what inference they should be able to make from the picture. Reject a
view that only names the steps or requires several unfamiliar notations at once.
Check visual coverage of the current explanation segment: if it claims a merge,
a reorganization or a selection, the visible state must expose that change when
it is the relation being taught. A static diagram of the starting objects does
not show what happened to them. Update the same figure or use linked states as
needed; a complete roadmap does not need a figure for every future topic.
Compare against the inspected source and the actual numerical model. Separate
illustration, measured data, simulation and real execution. Before asking about
a figure, verify the exact referent: quantity, input values, independent variable,
units, interval and current state. A plot of a value does not show its rate just
because both appear in the explanation. If an answer fits the displayed marks
but not the intended question, repair the mismatch before recording a learner
misconception. Recheck this alignment after a follow-up changes the example.

For abstract figures, also review the visual language: flat semantic marks,
precise geometry, restrained emphasis and a clear symbol/label hierarchy. Check
that it reads as the intended mathematical or analytical object rather than a
collection of UI buttons. A readable draft can still have the wrong style.
If a repair removes a connector, mark or transformation, repeat the meaning
review on the exact final spec; ensure the relationship still remains visible.

For the rendered review, inspect:

- The first state, the reveal and meaningful intermediate/extreme parameter
  values; all newly introduced representations and a return to an earlier state.
- Desktop and a narrow inline width around 320–390 px, plus light/dark themes.
  Read labels at actual size. Check the bottom of tall stacked scenes as well
  as the top; controls must follow the entire drawing without clipping it.
  Preview height is not a request for widget height. A tall preview can pass
  while the inline composition falls back or clips; inspect the actual available
  height, including replacement while the old figure remains open.
- Occlusion, attachment points, reference alignment, color roles and line
  crossings. For 3D, inspect useful alternate angles and moving contacts.
- Every offered control: does its action change the phenomenon and its readings
  together? Check pointer and keyboard, focus after redraw, reset/backtracking,
  reduced motion when applicable and touch when the host supports testing it.
- Language: match the requested locale in both preview and final host. Check
  labels, tooltips, controls, embedded text and accessible names; distinguish
  preserved source/code from accidentally copied example or fallback prose.
- Withholding: labels, colors, accessible descriptions, tooltips and motion must
  not disclose the answer to an open prediction before the actual response.

Repair the model, composition or renderer responsible for a defect; then inspect
again. Do not hide defects with fixture-specific offsets or polish colors around
a wrong representation. A schema pass proves accepted structure, not explanatory
quality. A successful tool update does not prove the browser interaction works.
If the widget reports a rejected update, describe the last confirmed view rather
than the requested destination. Repair the cause and issue a corrected update;
the saved presentation id alone does not prove that state was painted.

Keep a concise internal record of states viewed, interactions exercised and
remaining limits. Do not tell the person a touch or WebGL inspection happened
unless it did. If asked about a defect, answer candidly; the instruction to avoid
routine preparation chatter is not permission to conceal a limitation.

## Review progression as a conversation

Before publishing a progressive figure, keep a small internal review table: the
request this state answers, the relation that becomes visible, the source/model
check, the offered manipulation and the inspected configurations. Test a follow-up
that changes the representation, an interruption, a return and reopening from a
fresh connection. Separate scripted QA requests from real learner replies; never
record a test transcript as a person's prediction or evidence of understanding.

Also review the conversation itself: when a follow-up introduces a spatial or
quantitative relation, verify that the corresponding marks actually appeared or
changed in the published figure. A correct answer followed by another question
does not pass this check on its own. Check both a follow-up that needs a visual
change and one that can reuse the current state or stay in words; avoid producing
new cards only to satisfy a turn format.

Sample the transition itself, not only named endpoints. Check a pose before and
after its handoff, especially when text, SVG and 3D share identities. Rounding a
phase to select a new static picture while a timeline runs is still a jump. For
unlike geometries, use a deliberate separation or crossfade with explicit
correspondence rather than passing through unrelated teaching states on a direct
jump. Resize and change theme during a transition; verify reduced motion reaches
the same final model and selected object without replay.

When combining sources, reconcile row/column, axis and coordinate conventions
before drawing. Calculate one selected entry independently, then change an input
and recompute it. Stable colors cannot repair a transposed or inconsistent model.
A good endpoint screenshot cannot establish continuity, correct computation or
successful restoration.

## Bind the report to the final draft

Native preview returns `structuredContent.draftHash` plus the rendered
configuration. After inspecting the pixels, pass optional `review` on aporia_show
or aporia_update: `{draftHash, inference, evidence: string[], limitations?: string}`. `inference`
names the relation visible in the marks; `evidence` lists configurations and
interactions actually checked and their outcome. Keep the report concise and
honest, including any unsupported browser, keyboard or touch checks.

The server rejects a hash for another normalized spec or locale and persists the
report with that figure version. A structural patch invalidates it; a genuinely
unchanged spec can retain it. Saved source reads return the current draft hash
and only a matching review. For browser-inspected engines, call aporia_preview with `render: false` to obtain
the normalized draft identity without rendering, then inspect that same draft in
the actual browser. Saved source reads also return its fingerprint. Identity-only
output is not a preview or evidence that a browser ran.

A review is an author's report, not a machine verdict. Its existence does not
prove quality, meaningful motion or successful interaction. Reuse is limited to
the configurations actually inspected: a new presentation, parameter range or
viewport still needs its relevant check. Do not publish exploratory artifacts or
record synthetic test replies as learner evidence. Hosts without this metadata
remain compatible; the inspection obligation still applies.
