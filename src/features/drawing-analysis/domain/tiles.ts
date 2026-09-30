import type { BoundingBox } from './drawing-analysis';

export const TILE_EDGE = 1536;
export const TILE_OVERLAP = 0.15;
export type ImageRegion = { x: number; y: number; width: number; height: number };
export type AnalysisTile = { id: string; pixels: ImageRegion; bounds: BoundingBox };

// Distribute equal-sized tiles to avoid an almost entirely overlapping last tile.
function axisTiles(length: number, edge: number, overlap: number) {
  if (length <= edge) {
    return [{ start: 0, size: length }];
  }
  const count = Math.ceil((length - edge) / (edge * (1 - overlap))) + 1;
  if (count > 25) {
    throw new Error('タイル数の上限を超えています。');
  }
  const size = Math.ceil(length / (1 + (count - 1) * (1 - overlap)));
  return Array.from({ length: count }, (_, index) => ({
    start: Math.round((index * (length - size)) / (count - 1)),
    size,
  }));
}
export function createTiles(
  width: number,
  height: number,
  edge = TILE_EDGE,
  overlap = TILE_OVERLAP,
): AnalysisTile[] {
  if (
    ![width, height, edge].every((v) => Number.isSafeInteger(v) && v > 0) ||
    !Number.isFinite(overlap) ||
    overlap < 0.1 ||
    overlap > 0.2
  ) {
    throw new Error('画像サイズまたはタイル設定が不正です。');
  }
  const columns = axisTiles(width, edge, overlap);
  const rows = axisTiles(height, edge, overlap);
  if (columns.length * rows.length > 25) {
    throw new Error('タイル数の上限を超えています。画像を縮小してください。');
  }
  // A small image already fits into one detailed request; don't charge for a duplicate.
  if (columns.length * rows.length === 1) {
    return [];
  }
  return rows.flatMap((row, y) =>
    columns.map((column, x) => ({
      id: `tile-${y}-${x}`,
      pixels: { x: column.start, y: row.start, width: column.size, height: row.size },
      bounds: {
        x: column.start / width,
        y: row.start / height,
        width: column.size / width,
        height: row.size / height,
      },
    })),
  );
}
export function toPageBoundingBox(local: BoundingBox, region: BoundingBox): BoundingBox {
  const x = region.x + local.x * region.width;
  const y = region.y + local.y * region.height;
  return {
    x,
    y,
    width: Math.min(local.width * region.width, 1 - x),
    height: Math.min(local.height * region.height, 1 - y),
  };
}
export function intersectionOverUnion(a: BoundingBox, b: BoundingBox): number {
  const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  const intersection = width * height;
  const union = a.width * a.height + b.width * b.height - intersection;
  return union > 0 ? intersection / union : 0;
}
