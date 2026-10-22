# Flow: course or book with coverage

Use when the person wants to finish a course or a book: "I want to get through this course" or "I want to finish this book".
Served by aporia_guide with topic "course".

Coverage records what the person has reached. It is not mastery. Never say that the person has mastered a section because it is marked.

## Steps

1. Use the supplied table of contents or accessible course source. Ask for missing structure only when it cannot be retrieved from the available material.
2. Record the author's structure as source entries (kind source, provenance source, with the book or course name). One entry per part that matters to the plan: chapter, unit or section.
3. Use the saved position or current request. If still unclear, ask: "Which section are you on, and which one has stopped you?"
4. Record coverage for each section the person has reached: kind coverage, the section name in text, and the mark as the status: introduced, practiced, demonstrated or reviewed.
5. When a section depends on a concept the person has in another project, call aporia_recall to find it. Then record a bridge: kind bridge, concept set, and links[0] set to the other project's slug.
6. To see progress, call aporia_project with view "coverage". Show the summary in the person's words, not as a score.
7. For each section that is stuck, switch to flows/stuck.md. Do not record coverage as passed while the section is stuck.

## Rules

- Keep coverage and understanding apart. A section can be introduced and still have no evidence.
- The author's order is a useful default, not a forced curriculum. Adapt to the person's goal, prerequisites and available time; explain consequential departures.
- Do not list the whole book in one reply. Work through the next section.
- Use the same concept names across sections so the map stays readable.

## Example turn

The example is in English. You write in the person's language.

Assistant: "Which section are you on, and which one has stopped you?"

Person: "I am on section 4, the one about modulation; section 3 still does not make sense to me."

Assistant records coverage for sections 3 and 4 as introduced, notes that section 3 is stuck, and asks: "Which example in section 3 does not make sense?" Section 3 then goes to flows/stuck.md.
