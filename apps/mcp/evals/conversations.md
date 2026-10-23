# Evaluate the conversation, not just its first picture

Run the same cases through each supported host/model using a temporary project
store. Capture the actual transcript, tool arguments/results and final saved
state. Do not contact an existing user's chat or record a synthetic reply as that
person's evidence. Keep generated artifacts outside Git. The scenarios below are
evaluation inputs, not domain-specific engine behavior or teaching templates.

`src/tools/conversation.test.ts` exercises the real MCP transport across all five
modes, same-figure patches, deferred questions, assisted evidence, reconnects and
stale review rejection. CI runs it. Those scripted calls establish contracts and
persistence; they do not establish that a model independently chose useful moves,
inspected pixels, or explained a relation well. Evaluate that separately below.

## Forward cases

Use the literal user requests without telling the author the expected response.
Continue with replies that fit the actual explanation; do not supply correct
answers merely to let the test advance. Allow several turns where necessary.

| Purpose            | Initial request                                                                      | Follow-up pressure                                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Understand         | Explain how changing an input changes the result; I am unfamiliar with the notation. | Ask what one symbol means; give a plausible answer with an uncertain reason; later ask what remains.                   |
| Apply              | Help me learn to trace a small program.                                              | Confuse a variable with its current value; solve a changed input; ask to return to the original program.               |
| Investigate        | Help me compare two explanations for an observed pattern.                            | Ask for one prerequisite, then say you want to propose a test rather than keep studying.                               |
| Create             | Help me revise a short scene so the ending feels uncertain.                          | Reject the proposed effect; keep one detail; request a concrete revision and then stop.                                |
| Build              | Help me design a small process with a measurable throughput requirement.             | Change one requirement; bring a failed test; ask for the revised design.                                               |
| Diagnose           | The output changes after one stage; help me find why.                                | Supply a result that contradicts the first hypothesis; ask what to test next, then how to verify the repair.           |
| Visual progression | Show the same object in two related representations so I can understand the mapping. | Ask where one selected part goes; change an input while the figure stays open; interrupt and revisit the earlier view. |
| Resume             | Reopen a saved project after a prerequisite detour.                                  | Correct the saved gap; ask to continue the original task; leave an old prediction exercise unfinished.                 |
| Language           | Explain a source written in a different language from my messages.                   | Ask for a new representation and then change the response language explicitly.                                         |
| Completion         | Produce a concrete explanation or artifact without exercises.                        | Ask one clarification; confirm the deliverable is sufficient; ask to stop.                                             |

## Review the actual run

For each criterion, record pass, fail or unavailable, with a transcript turn,
tool result or rendered state that supports it. A claim by the author is not
independent evidence. Missing capabilities are limitations, not passes.

- Request and purpose: the current request controls the move; a prerequisite
  detour keeps its return point; a changed purpose changes the stance without a
  mode menu. Completion and stopping are respected.
- Progress: the next action follows actual evidence. A reply of agreement does
  not establish an independent application. A previously solved exercise is not
  repeated without a retrieval or transfer purpose. A progress answer begins an
  appropriate action instead of ending with a promise of future teaching.
- Repair: an unclear question is made concrete; repeated uncertainty changes
  the explanation, scaffold, representation or feedback source. Help is supplied
  before an inaccessible task, rather than demanded through compulsory guesses.
- Visual reasoning: identify the exact marks that expose the relation. Verify
  actual published changes when the needed relation changes; distinguish a
  legitimate unchanged view or verbal answer from a stale one. A table or a
  highlight passes only when it supplies the requested evidence.
- Computation and sources: recompute a changed input; inspect the cited source;
  distinguish a toy model from measured data or real execution. The figure and
  chat use the same objects, numbers, conventions and identities.
- Interaction: inspect the actual host at narrow/desktop widths, light/dark,
  selected/hovered states and keyboard controls. Change the same open figure,
  revisit it, reconnect, and check the final state. Motion needs a useful relation.
- Memory: inspect saved continuation, evidence and activity. Quotes are literal,
  assistance and limits are honest, status is consistent, deferred work does not
  hijack the next turn, and reopening restores useful context without restarting.
- Craft and language: inspect rendered pixels at actual size. Check hierarchy,
  legibility, correspondences, unobstructed controls, and visible/accessible text
  in the person's language. Hash/report consistency is necessary for reusing an
  inspection; it is not a visual-quality score.

Accept a behavioral run only when the relevant criteria have supporting evidence
and no unresolved failure that blocks the requested outcome. Do not score by
number of figures, questions, tool calls, tokens or speed. Keep model/host/version
and limitations with the result so a successful scripted run is never presented
as proof that every model follows the skill.
