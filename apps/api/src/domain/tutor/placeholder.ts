export interface TutorChunk {
  readonly text: string;
  readonly momentRef?: string;
}

/** Phase 0 tutor: a fixed reply that names the new figure. No model is called. */
export function placeholderTutorChunks(momentId: string, figNumber: number, expr: string): readonly TutorChunk[] {
  return [
    { text: "Mira la " },
    { text: `Fig. ${String(figNumber)}`, momentRef: momentId },
    { text: `: aquí tienes la curva de f(x) = ${expr}.` },
  ];
}
