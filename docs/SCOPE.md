# Aporia scope contract

This file says which requests Aporia owns and which it leaves alone. Every host routes on the same words. The text
comes from one place, `apps/mcp/src/guide/scope.ts`, and `scope.test.ts` checks that this file quotes it exactly.

## Use when

The person wants to understand or make **one thing, now**. They signal confusion, or they ask for depth or a picture.
They may also be continuing an Aporia project.

Examples of the signal: not understanding why something happens, wanting a request explained with a drawing, or wanting
help to understand a piece of code or a result. They are examples of meaning, not keywords: routing never depends on the
person's language or on particular phrases, and no surface quotes trigger phrases.

The signal still applies inside a code repository. "Help me understand this code" belongs to Aporia even when the
working directory is a project.

## Not for

- plain lookups or conversions ("what's the capital of Australia", "convert 5 miles to km")
- routine coding, debugging or edits ("why does this test fail", "rename getUser to fetchUser")
- study plans or schedules
- spaced review or mastery tracking: Aporia keeps a plain record of what happened in a project, never a schedule or a level
- quizzes on saved notes
- **reminders or to-dos**: these are not Aporia's job. Aporia never schedules anything and never pings the person.
- developing Aporia itself

In these cases the assistant answers without the Aporia tools.

**Coming back later.** Aporia schedules nothing. At a close where the person may want to return to the idea, it says
"If you want to review this later, ask for it as study." (`LATER` in `scope.ts`), naming no tool.

## Where the contract is stated

Every surface says the same thing.

| Surface                                            | Text                                                                                                                                                |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Skill description (`SKILL.md`, Claude, Codex, omp) | `SKILL_DESCRIPTION`, below                                                                                                                          |
| MCP server instructions                            | Start with `SCOPE_LEAD`, below. The scope is complete within the first 512 characters, and the full instructions stay under 1000.                   |
| `aporia_begin` description                         | `BEGIN_DESCRIPTION`: the same signal, triggers, `NOT_FOR` list and `LATER` closing sentence.                                                        |
| `figure_state`, `view_log`                         | App-only (`_meta.ui.visibility: ["app"]`), described as internal, never called from the conversation.                                               |
| Tool annotations                                   | `apps/mcp/src/tools/annotations.ts`: every tool is local (`openWorldHint: false`) and none is destructive. Read tools are read-only and idempotent. |
| Host files (`AGENTS.md`, omp)                      | A "Scope" section with the same "use when" and "not for" text.                                                                                      |
| Hooks                                              | None. Aporia injects nothing into each prompt, so routing depends only on the text above.                                                           |

Skill description:

> Guides a person to understand or make one thing through a visual dialogue with interactive figures and per-project memory. Use this skill first, instead of a text or ASCII answer, when the person signals confusion, or asks for depth or a visual, about one thing now (a concept, code or a result), or continues an Aporia project, even in a code repo. Not for lookups or conversions, routine coding, debugging or edits, study plans or schedules, spaced review or mastery tracking, quizzes on saved notes, reminders or to-dos, or developing Aporia.

Start of the server instructions:

> Aporia: visual help to understand or make one thing. When the person signals confusion, or asks for depth or a visual, about one thing now (a concept, code or a result) or continues an Aporia project, call aporia_begin before answering, even in a code repo. Not for lookups or conversions, routine coding, debugging or edits, study plans or schedules, spaced review or mastery tracking, quizzes on saved notes, reminders or to-dos, or developing Aporia: answer without Aporia.

## Routing eval

`apps/mcp/evals/routing/` contains prompts that should trigger Aporia (`should-trigger` tag) and prompts that should not
(`should-not-trigger` tag). The should-not set includes a plain coding question and a quiz on saved notes, both asked inside
a code repository created by each case's scaffold script, and a spoken drill of a study subject. A should-trigger case passes when `aporia_begin` is called. A should-not case passes
when neither `aporia_begin` nor the Skill is called.

The eval runs the real local server, because the server instructions carry half of the contract and mocked servers send
none. The server stores its projects in the run's temporary home. Run it from the repository root after
`pnpm --dir apps/mcp build`:

```sh
claude plugin eval . --eval-dir apps/mcp/evals/routing --model haiku --ablation none --scaffold \
  --mocks off --allow-tools 'mcp__plugin_aporia_aporia__*' --runs 3
```

On 2026-11-14 with Haiku, 3 runs per case: should-trigger 15/15, should-not-trigger 27/27 (21/21, then 6/6 for the
subject drill and the saved-notes quiz in a code repository, added in review).
Those runs used case prompts partly in Spanish. Every case prompt is now English and the scope text no longer quotes trigger phrases, so the
results above are not evidence for the current text: rerun the command and record the new result.

Change the scope in `scope.ts`, rebuild, and run the eval again. Never edit a single surface by itself.
