export interface Usage {
  readonly input: { readonly noCache: number; readonly cacheRead: number; readonly cacheWrite: number };
  readonly output: { readonly visible: number; readonly reasoning: number };
}

export const ZERO_USAGE: Usage = {
  input: { noCache: 0, cacheRead: 0, cacheWrite: 0 },
  output: { visible: 0, reasoning: 0 },
};

export function addUsage(a: Usage, b: Usage): Usage {
  return {
    input: {
      noCache: a.input.noCache + b.input.noCache,
      cacheRead: a.input.cacheRead + b.input.cacheRead,
      cacheWrite: a.input.cacheWrite + b.input.cacheWrite,
    },
    output: { visible: a.output.visible + b.output.visible, reasoning: a.output.reasoning + b.output.reasoning },
  };
}

export const totalInputTokens = (u: Usage): number => u.input.noCache + u.input.cacheRead + u.input.cacheWrite;
export const totalOutputTokens = (u: Usage): number => u.output.visible + u.output.reasoning;
