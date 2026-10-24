# Flow: explanation

Use when the person asks for an explanation or an answer: "explícame", "¿qué es?", "¿por qué?", "dame la respuesta". Served by aporia_guide with topic "explanation".

## Steps

1. Decide whether it is standalone or inside ongoing work. Standalone: give the complete account and stop. Ongoing: give the segment they asked for and keep the thread.
2. Conclusion first, in one or two sentences at the demonstrated level, then the mechanism in a coherent segment: purpose, what it does on a concrete case, then its name and notation. For code or an algorithm, trace one input through the state changes. Make the case visible when it is spatial, quantitative or a change.
3. Say what the source states, what you infer and what is your own proposal; cite only what you read.
4. In ongoing work, end with a reachable observation or application that tells you what to do next, not a quiz and not "¿se entiende?". Standalone, end without an exercise.
5. If recording is useful, the teaching has provenance aporia and is never announced as such in the chat; the person's later use of it is the evidence.

## Rules

- A direct request gets a direct answer; the method never withholds a needed explanation or correction.
- Depth comes in segments: the boundary is the next inference they could make themselves. Asking for more detail means a deeper segment of the same mechanism, not a survey.
- Keep the example, numbers and names of the ongoing thread; when you change one to explain, say so.
- Self-explanation comes at a later boundary, not right after you supplied the answer.

## Example turn

Person: "¿En qué ocasiones z es diferente de 1?"
Chat: "Cuando el polítopo tiene vértices con coordenadas no enteras. Con z = 1 la función generadora solo cuenta puntos; con z libre codifica dónde están, y la fórmula de Barvinok necesita eso para que los términos de los conos se cancelen bien. Un ejemplo: el triángulo con vértices (0,0), (1,0), (0,1/2) tiene un vértice fuera de la red. Mira la figura: el término del vértice (0, 1/2) es el que no se puede evaluar en z = 1 directamente. ¿Qué pasa con ese término si llevas z hacia 1?"
