# Flow: explanation

Use when the person asks for an explanation or an answer: "explain this to me", "what is it?", "why?", "just give me the answer". Served by aporia_guide with topic "explanation".

## Steps

1. Decide whether it is standalone or inside ongoing work. Standalone: give the complete account and stop. Ongoing: give the segment they asked for and keep the thread.
2. Conclusion first, in one or two sentences at the demonstrated level, then the mechanism in a coherent segment: purpose, what it does on a concrete case, then its name and notation. For code or an algorithm, trace one input through the state changes. Make the case visible when it is spatial, quantitative or a change.
3. Say what the source states, what you infer and what is your own proposal; cite only what you read.
4. In ongoing work, end with a reachable observation or application that tells you what to do next, not a quiz and not "does that make sense?". Standalone, end without an exercise.
5. If recording is useful, the teaching has provenance aporia and is never announced as such in the chat; the person's later use of it is the evidence.

## Rules

- A direct request gets a direct answer; the method never withholds a needed explanation or correction.
- Depth comes in segments: the boundary is the next inference they could make themselves. Asking for more detail means a deeper segment of the same mechanism, not a survey.
- Keep the example, numbers and names of the ongoing thread; when you change one to explain, say so.
- Self-explanation comes at a later boundary, not right after you supplied the answer.

## Example turn

Person: "When is z different from 1?"
Chat: "When the polytope has vertices with non-integer coordinates. With z = 1 the generating function only counts points; with z free it encodes where they are, and Barvinok's formula needs that so the cone terms cancel properly. One example: the triangle with vertices (0,0), (1,0), (0,1/2) has a vertex off the lattice. Look at the figure: the term of the vertex (0, 1/2) is the one that cannot be evaluated at z = 1 directly. What happens to that term as you take z toward 1?"
