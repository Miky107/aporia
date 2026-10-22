/** Resolve the sRGB mixes emitted by the runtime for portable SVG rasterizers. */
export function resolveColorMixes(svg: string): string {
  return svg.replace(
    /color-mix\(in srgb,\s*(#[\da-f]{6}|#[\da-f]{3})\s+([\d.]+)%,\s*(#[\da-f]{6}|#[\da-f]{3})\s*\)/gi,
    (_match, foreground: string, percent: string, background: string) => {
      const a = channels(foreground),
        b = channels(background);
      const share = Math.min(100, Math.max(0, Number(percent))) / 100;
      return `#${a
        .map((value, i) =>
          Math.round(value * share + (b[i] ?? 0) * (1 - share))
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")}`;
    },
  );
}

function channels(hex: string): number[] {
  const value =
    hex.length === 4
      ? hex
          .slice(1)
          .split("")
          .map((c) => c + c)
          .join("")
      : hex.slice(1);
  return [0, 2, 4].map((offset) => Number.parseInt(value.slice(offset, offset + 2), 16));
}
