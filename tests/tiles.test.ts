import { describe, expect, it } from 'vitest';

import {
  AnalysisViewSchema,
  FULL_PAGE_BOUNDS,
} from '@/features/drawing-analysis/domain/analysis-view';
import type {
  BoundingBox,
  DrawingElement,
} from '@/features/drawing-analysis/domain/drawing-analysis';
import {
  DrawingAnalysisOutputSchema,
  DrawingAnalysisSchema,
  DrawingElementSchema,
  elementTypes,
} from '@/features/drawing-analysis/domain/drawing-analysis.schema';
import {
  type AnalysisPart,
  mergeAnalyses,
} from '@/features/drawing-analysis/domain/merge-analyses';
import {
  createTiles,
  intersectionOverUnion,
  toPageBoundingBox,
} from '@/features/drawing-analysis/domain/tiles';
import { TestDrawingAnalyzer } from '@/features/drawing-analysis/infrastructure/ai/test-drawing-analyzer';
import {
  MAX_RENDER_EDGE,
  MAX_RENDER_PIXELS,
  PDF_RENDER_SCALE,
  renderScale,
} from '@/lib/image/render-limits';

function element(
  rawText: string | null = 'D02',
  box: BoundingBox = { x: 0.4, y: 0.3, width: 0.05, height: 0.04 },
): DrawingElement {
  return DrawingElementSchema.parse({
    id: 'e1',
    type: 'door',
    rawText,
    label: rawText,
    bbox: box,
    properties: {
      material: null,
      roomName: null,
      thicknessMm: null,
      dimensionMm: null,
      roomNumber: null,
      areaSqm: null,
      normalizedText: null,
    },
    notes: null,
    confidence: 0.8,
  });
}
function part(
  id: string,
  elements: DrawingElement[],
  bounds: BoundingBox = FULL_PAGE_BOUNDS,
): AnalysisPart {
  return {
    id,
    view: { kind: id === 'overview' ? 'overview' : 'tile', bounds },
    analysis: {
      documentType: 'architectural_drawing',
      pageNumber: 1,
      summary: 'plan',
      elements: elements.map((el) => ({
        ...el,
        bbox: {
          x: (el.bbox.x - bounds.x) / bounds.width,
          y: (el.bbox.y - bounds.y) / bounds.height,
          width: el.bbox.width / bounds.width,
          height: el.bbox.height / bounds.height,
        },
      })),
      warnings: [],
    },
  };
}
describe('rendering and tile geometry', () => {
  it('renders PDF at 4x when possible and caps edge and memory', () => {
    expect(renderScale(595, 842, PDF_RENDER_SCALE)).toBe(4);
    for (const [width, height] of [
      [10000, 8000],
      [8000, 10000],
      [2000, 2000],
      [30000, 100],
    ]) {
      const scale = renderScale(width, height, PDF_RENDER_SCALE);
      expect(Math.max(width, height) * scale).toBeLessThanOrEqual(MAX_RENDER_EDGE);
      expect(width * height * scale * scale).toBeLessThanOrEqual(MAX_RENDER_PIXELS + 0.01);
    }
    expect(renderScale(100, 100, 1)).toBe(1);
  });
  it.each([
    [6000, 4000],
    [4000, 6000],
    [1600, 1200],
    [1537, 1537],
    [6000, 100],
  ])('covers %i × %i without gaps, with 10–20%% overlap', (width, height) => {
    const tiles = createTiles(width, height);
    expect(tiles.length).toBeGreaterThan(1);
    expect(tiles.length).toBeLessThanOrEqual(25);
    for (const axis of ['x', 'y'] as const) {
      const dimension = axis === 'x' ? 'width' : 'height';
      const length = axis === 'x' ? width : height;
      const slices = [
        ...new Map(tiles.map((tile) => [tile.pixels[axis], tile.pixels])).values(),
      ].sort((a, b) => a[axis] - b[axis]);
      expect(slices[0][axis]).toBe(0);
      expect(slices.at(-1)![axis] + slices.at(-1)![dimension]).toBe(length);
      for (let i = 1; i < slices.length; i++) {
        const overlap =
          (slices[i - 1][axis] + slices[i - 1][dimension] - slices[i][axis]) /
          slices[i - 1][dimension];
        expect(overlap).toBeGreaterThanOrEqual(0.1);
        expect(overlap).toBeLessThanOrEqual(0.2);
      }
    }
    for (const tile of tiles) {
      expect(tile.pixels.width).toBeLessThanOrEqual(1536);
      expect(tile.pixels.height).toBeLessThanOrEqual(1536);
      expect(AnalysisViewSchema.safeParse({ kind: 'tile', bounds: tile.bounds }).success).toBe(
        true,
      );
      expect(toPageBoundingBox(FULL_PAGE_BOUNDS, tile.bounds)).toEqual(tile.bounds);
    }
  });
  it('skips duplicate requests for small images and rejects invalid dimensions', () => {
    expect(createTiles(1200, 800)).toEqual([]);
    for (const [width, height] of [
      [0, 1],
      [1, -1],
      [NaN, 10],
      [Infinity, 10],
      [Number.MAX_SAFE_INTEGER, 10],
    ]) {
      expect(() => createTiles(width, height)).toThrow();
    }
    expect(() => createTiles(6000, 6000, 1536, 0.5)).toThrow();
  });
  it('maps local normalized coordinates to page coordinates', () => {
    const result = toPageBoundingBox(
      { x: 0.2, y: 0.3, width: 0.4, height: 0.2 },
      { x: 0.4, y: 0.1, width: 0.5, height: 0.6 },
    );
    expect(result.x).toBeCloseTo(0.5);
    expect(result.y).toBeCloseTo(0.28);
    expect(result.width).toBeCloseTo(0.2);
    expect(result.height).toBeCloseTo(0.12);
  });
  it('computes IoU and safely handles zero-area boxes', () => {
    const a = { x: 0, y: 0, width: 0.5, height: 0.5 };
    expect(intersectionOverUnion(a, a)).toBe(1);
    expect(intersectionOverUnion(a, { ...a, x: 0.25, y: 0.25 })).toBeCloseTo(1 / 7);
    expect(intersectionOverUnion(a, { ...a, x: 0.5, y: 0.5 })).toBe(0);
    expect(intersectionOverUnion({ ...a, width: 0 }, { ...a, width: 0 })).toBe(0);
  });
});
describe('conservative merge', () => {
  it.each(['Ｄ０２', 'd02', 'D02\n', 'D 02'])(
    'keeps OCR spelling %j distinct from D02',
    (rawText) => {
      const result = mergeAnalyses(
        [part('overview', [element('D02')]), part('tile-a', [element(rawText)])],
        1,
      );
      expect(result.elements.map((item) => item.rawText)).toEqual(['D02', rawText]);
    },
  );
  it.each(['', ' \n', null])('does not merge empty OCR %j', (rawText) => {
    const result = mergeAnalyses(
      [part('overview', [element(rawText)]), part('tile-a', [element(rawText)])],
      1,
    );
    expect(result.elements).toHaveLength(2);
  });
  it('merges overview and overlapping tiles without modifying raw OCR or averaging confidence', () => {
    const overview = element('D02\n');
    overview.confidence = 0.99;
    const detail = element('D02\n');
    detail.confidence = 0.3;
    detail.properties.normalizedText = 'Door D02';
    detail.properties.material = 'steel';
    const result = mergeAnalyses(
      [
        part('overview', [overview]),
        part('tile-a', [detail], { x: 0.3, y: 0.2, width: 0.5, height: 0.5 }),
        part('tile-b', [detail], { x: 0.35, y: 0.25, width: 0.4, height: 0.4 }),
      ],
      1,
    );
    expect(result.elements).toHaveLength(1);
    expect(result.elements[0]).toMatchObject({
      id: 'e1',
      rawText: 'D02\n',
      confidence: 0.3,
      properties: { normalizedText: 'Door D02', material: 'steel' },
    });
    expect(result.elements[0].bbox.x).toBeCloseTo(0.4);
    expect(overview.rawText).toBe('D02\n');
  });
  it('keeps different tags, same tag in different locations, and blank OCR separate', () => {
    const result = mergeAnalyses(
      [
        part('overview', [element()]),
        part('tile-a', [element('D03')]),
        part('tile-b', [element('D04')]),
        part('tile-c', [element('D02', { x: 0.7, y: 0.7, width: 0.05, height: 0.04 })]),
        part('tile-d', [element(null)]),
        part('tile-e', [element(null)]),
      ],
      1,
    );
    expect(result.elements).toHaveLength(6);
    expect(new Set(result.elements.map((el) => el.id)).size).toBe(6);
  });
  it('does not collapse same-view entities or different element types', () => {
    const second = { ...element(), id: 'e2' };
    const result = mergeAnalyses(
      [part('overview', [element(), second]), part('tile-a', [{ ...element(), type: 'window' }])],
      1,
    );
    expect(result.elements).toHaveLength(3);
  });
  it('preserves a complete overview bbox when tile text is clipped at an internal edge', () => {
    const full = element('D02', { x: 0.4, y: 0.3, width: 0.1, height: 0.04 });
    const cut = element('D02', { x: 0.44, y: 0.3, width: 0.06, height: 0.04 });
    const result = mergeAnalyses(
      [
        part('overview', [full]),
        part('tile-a', [cut], { x: 0.44, y: 0.2, width: 0.5, height: 0.5 }),
      ],
      1,
    );
    expect(result.elements).toHaveLength(1);
    expect(result.elements[0].bbox).toEqual(full.bbox);
  });
  it('rejects page mismatch and keeps warnings without duplicates', () => {
    const a = part('overview', [element()]);
    a.analysis.warnings = ['uncertain'];
    expect(mergeAnalyses([a], 1, ['uncertain']).warnings).toEqual(['uncertain']);
    expect(() => mergeAnalyses([a], 2)).toThrow('ページ番号');
  });
});
describe('shared required schema', () => {
  it.each(elementTypes)('supports %s', (type) => {
    expect(DrawingElementSchema.safeParse({ ...element(), type }).success).toBe(true);
  });
  it('preserves room identity, area, original text, and separate normalization', () => {
    const raw = '会 議 室\n００２\n12.50 ㎡';
    const room = DrawingElementSchema.parse({
      ...element(raw),
      type: 'room',
      properties: {
        ...element().properties,
        roomName: '会議室',
        roomNumber: '002',
        areaSqm: 12.5,
        normalizedText: '会議室 002 12.5 m²',
      },
    });
    expect(room.rawText).toBe(raw);
    expect(room.properties.roomNumber).toBe('002');
    expect(
      DrawingElementSchema.safeParse({ ...room, properties: { ...room.properties, areaSqm: -1 } })
        .success,
    ).toBe(false);
  });
  it('requires all nullable fields in both application and provider schemas', async () => {
    const fixture = await new TestDrawingAnalyzer().analyze({
      imageBase64: '',
      mimeType: 'image/png',
      pageNumber: 1,
    });
    expect(fixture.elements[0].id).toBe('test-wall-01');
    expect(fixture.elements[0].properties.areaSqm).toBeNull();
    const json = JSON.parse(JSON.stringify(fixture));
    delete json.elements[0].properties.areaSqm;
    delete json.elements[0].properties.roomNumber;
    delete json.elements[0].properties.normalizedText;
    expect(DrawingAnalysisSchema.safeParse(json).success).toBe(false);
    expect(DrawingAnalysisOutputSchema.safeParse(json).success).toBe(false);
  });
  it('test provider returns local boxes only for a contained fixed fixture', async () => {
    const provider = new TestDrawingAnalyzer();
    const input = { imageBase64: '', mimeType: 'image/png', pageNumber: 2 };
    const region = { x: 0.1, y: 0.2, width: 0.5, height: 0.5 };
    const tile = await provider.analyze({ ...input, view: { kind: 'tile', bounds: region } });
    expect(tile.elements).toHaveLength(1);
    expect(toPageBoundingBox(tile.elements[0].bbox, region).x).toBeCloseTo(0.2);
    expect(
      (
        await provider.analyze({
          ...input,
          view: { kind: 'tile', bounds: { x: 0.8, y: 0.8, width: 0.2, height: 0.2 } },
        })
      ).elements,
    ).toEqual([]);
  });
});
