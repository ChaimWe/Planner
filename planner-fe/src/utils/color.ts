const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0);
export const luminance = (hex: string) => {
  const [r, g, b] = channels(hex).map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
/** A colour with transparency is drawn over white, so its text colour is chosen by what the eye sees. */
export const solid = (hex: string) => {
  if (hex.length < 9) return hex;
  const a = parseInt(hex.slice(7, 9), 16) / 255;
  return `#${channels(hex)
    .map((c) =>
      Math.round(c * a + 255 * (1 - a))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
};
/** Text on a shift's own colour: black on a bright one and white on a dark one, unless the other reads better (4.5:1). */
export const inkOn = (hex: string) => {
  const [r, g, b] = channels(solid(hex));
  const pair = (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.5 ? ['#000000', '#ffffff'] : ['#ffffff', '#000000'];
  return pair.find((ink) => contrast(solid(hex), ink) >= 4.5) ?? '#000000';
};
/** The two variables every shift-coloured element needs. */
export const shiftVars = (color: string) =>
  ({ '--shift': solid(color), '--shift-ink': inkOn(color) }) as React.CSSProperties;
