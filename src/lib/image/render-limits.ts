export const MAX_RENDER_EDGE = 6000;
export const MAX_RENDER_PIXELS = 24_000_000;
export const PDF_RENDER_SCALE = 4; // 72 PDF points/inch × 4 = 288 dpi, subject to memory limits.
export const OVERVIEW_EDGE = 2400;
export function renderScale(width: number, height: number, preferred: number) {
  if (![width, height, preferred].every((value) => Number.isFinite(value) && value > 0)) {
    throw new Error('画像サイズが不正です。');
  }
  return Math.min(
    preferred,
    MAX_RENDER_EDGE / Math.max(width, height),
    Math.sqrt(MAX_RENDER_PIXELS / (width * height)),
  );
}
