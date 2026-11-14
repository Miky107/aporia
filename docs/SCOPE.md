# Aporia scope contract

This file says which requests Aporia owns and which it leaves alone. Every host routes on the same words. The text
comes from one place, `apps/mcp/src/guide/scope.ts`, and `scope.test.ts` checks that this file quotes it exactly.

## Use when

The person wants to understand or make **one thing, now**. They signal confusion, or they ask for depth or a picture.
They may also be continuing an Aporia project.

| English                               | Español                          |
| ------------------------------------- | -------------------------------- |
| "I don't get why…"                    | "no entiendo por qué…"           |
| "explain it with a drawing"           | "explícame con un dibujo"        |
| "help me understand this code/result" | "ayúdame a entender este código" |

These triggers still apply inside a code repository. "Help me understand this code" belongs to Aporia even when the
working directory is a project.

## Not for

- plain lookups or conversions ("what's the capital of Australia", "convert 5 miles to km")
- routine coding, debugging or edits ("why does this test fail", "rename getUser to fetchUser")
- study plans or schedules
- quizzes on saved notes
- **reminders or to-dos**: these are not Aporia's job. Aporia never schedules anything and never pings the person.
- developing Aporia itself

In these cases the assistant answers without the Aporia tools.

**Due reviews.** Aporia offers a due review only while the person is already working in that Aporia project. Example:
`aporia_recall` lists the due reviews, and the course and review prompts start "Inside an Aporia project". Aporia does
not offer reviews elsewhere and does not remind the person about them.

## Where the contract is stated

Every surface says the same thing.

| Surface                                            | Text                                                                                                                                                |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Skill description (`SKILL.md`, Claude, Codex, omp) | `SKILL_DESCRIPTION`, below                                                                                                                          |
| MCP server instructions                            | Start with `SCOPE_LEAD`, below. The scope is complete within the first 512 characters, and the full instructions stay under 1000.                   |
| `aporia_begin` description                         | Opens with the scope and its exclusions (lookups, routine coding, reminders).                                                                       |
| `aporia_recall`, prompts                           | Due reviews only inside an Aporia project.                                                                                                          |
| `figure_state`, `view_log`                         | App-only (`_meta.ui.visibility: ["app"]`), described as internal, never called from the conversation.                                               |
| Tool annotations                                   | `apps/mcp/src/tools/annotations.ts`: every tool is local (`openWorldHint: false`) and none is destructive. Read tools are read-only and idempotent. |
| Host files (`AGENTS.md`, omp)                      | A "Scope" section with the same "use when" and "not for" text.                                                                                      |
| Hooks                                              | None. Aporia injects nothing into each prompt, so routing depends only on the text above.                                                           |

Skill description:

> Guides a person to understand or make one thing through a visual dialogue with interactive figures and per-project memory. Use this skill first, instead of a text or ASCII answer, when the person signals confusion or asks for depth or a visual about one thing now ("I don't get why…", "explain it with a drawing", "help me understand this code/result", "no entiendo por qué…", "explícame con un dibujo", "ayúdame a entender este código"), or continues an Aporia project, even in a code repo. Not for plain lookups or conversions, routine coding, debugging or edits, study plans or schedules, quizzes on saved notes, reminders or to-dos, and developing Aporia itself.

Start of the server instructions:

> Aporia: guided, visual help to understand or make one thing. When the person signals confusion or asks for depth or a visual about one thing now ("no entiendo por qué…", "help me understand this code/result") or continues an Aporia project, call aporia_begin before answering, even in a code repo. Not for plain lookups or conversions, routine coding, debugging or edits, study plans or schedules, quizzes on saved notes, reminders or to-dos, and developing Aporia itself: answer those without Aporia tools.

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

Change the scope in `scope.ts`, rebuild, and run the eval again. Never edit a single surface by itself.
