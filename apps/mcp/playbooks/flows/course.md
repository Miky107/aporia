# Flow: substantial source-based work with coverage

Use when understanding substantial material requires keeping a route through its actual content: a document, course, system or other supplied source. This is not a mandatory syllabus for a short question.
Served by aporia_guide with topic "course".

Coverage records what the person has reached. It is not mastery. Never say that the person has mastered a section because it is marked.

## Steps

1. Inspect the supplied source and its actual structure, relevant claims, mechanisms, artifacts and evidence. Ask for missing structure only when it cannot be retrieved from the available material.
2. Record the author's structure as source entries (kind source, provenance source, with the actual source reference). Record only parts that matter to the requested outcome, using the source's own names rather than a universal section template.
3. Use the saved position or current request. Infer the next part from the current question and what has been demonstrated; ask only if an ambiguity changes the route.
4. Record coverage for each section the person has reached: kind coverage, the section name in text, and the mark as the status: introduced, practiced, demonstrated or reviewed.
5. When a section depends on a concept the person has in another project, call aporia_recall to find it. Then record a bridge: kind bridge, concept set, and links[0] set to the other project's slug.
6. To see progress, call aporia_project with view "coverage". Show the summary in the person's words, not as a score.
7. Repair a consequential local gap with flows/stuck.md, keeping the source return point in continuation. After enough support to use the idea, return to the larger task; record remaining gaps instead of treating every prerequisite as a gate.

## Rules

- Keep coverage and understanding apart. A section can be introduced and still have no evidence.
- The author's order is a useful default, not a forced curriculum. Adapt to the person's goal, prerequisites and available time; explain consequential departures.
- Separate orientation from the current explanation segment. A request to understand substantial material in detail can need a brief map of its contribution, implementation and evidence, followed by depth in the mechanism currently being worked through. Keep the rest in the route rather than presenting every unfamiliar mechanism at once. An explicit complete standalone review or reference account should develop the requested scope without an exercise. Explain how the mechanism and implementation steps connect, what the evidence establishes and where the limits apply. Merely naming each requested topic is not complete coverage.
- Use coverage and evidence to distinguish a local pattern from the larger capability. Include whatever the actual source and outcome require; do not hardcode a paper, discipline or standard sequence.
- Use the same concept names across sections so the map stays readable.

## Example turn

The example is in English. You write in the person's language.

Assistant: "Which section are you on, and which one has stopped you?"

Person: "I am on section 4, the one about modulation; section 3 still does not make sense to me."

Assistant records coverage for sections 3 and 4 as introduced, notes that section 3 is stuck, and asks: "Which example in section 3 does not make sense?" Section 3 then goes to flows/stuck.md.
