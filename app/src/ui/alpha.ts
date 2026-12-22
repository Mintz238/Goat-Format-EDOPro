/** `#rrggbb` (or the themed `var(--x, #rrggbb)` the build makes of it) with a two-digit hex alpha. */
export function withAlpha(color: string, alpha: string): string {
  const hex = color.match(/#[0-9a-fA-F]{6}\b/);
  return hex ? hex[0] + alpha : color;
}
