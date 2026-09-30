import { expect, it } from 'vitest';

import { DEFAULT_ELEMENT_FILTERS, filterElements } from '@/components/analysis/element-filters';
import type { DrawingElement } from '@/features/drawing-analysis/domain/drawing-analysis';
import { elementTypes } from '@/features/drawing-analysis/domain/drawing-analysis.schema';
import { TestDrawingAnalyzer } from '@/features/drawing-analysis/infrastructure/ai/test-drawing-analyzer';

async function fixture() {
  const {
    elements: [element],
  } = await new TestDrawingAnalyzer().analyze({
    imageBase64: '',
    mimeType: 'image/png',
    pageNumber: 1,
  });
  return [
    { ...element, id: 'high', type: 'wall', confidence: 0.9 },
    { ...element, id: 'boundary', type: 'door', confidence: 0.7 },
    { ...element, id: 'low', type: 'window', confidence: 0.5 },
    { ...element, id: 'null', type: 'door', confidence: null },
    { ...element, id: 'room', type: 'room', confidence: 0.9 },
  ] satisfies DrawingElement[];
}
it('shows every defined type initially and accepts an empty type selection', async () => {
  const [element] = await fixture();
  const elements = elementTypes.map((type) => ({ ...element, type }));
  expect(filterElements(elements, DEFAULT_ELEMENT_FILTERS)).toEqual(elements);
  expect(filterElements(elements, { ...DEFAULT_ELEMENT_FILTERS, types: [] })).toEqual([]);
});
it('combines multiple types with review conditions without changing the data', async () => {
  const elements = await fixture();
  const before = JSON.stringify(elements);
  expect(
    filterElements(elements, {
      ...DEFAULT_ELEMENT_FILTERS,
      reviewOnly: true,
      types: ['door', 'room'],
    }).map((el) => el.id),
  ).toEqual(['null', 'room']);
  expect(JSON.stringify(elements)).toBe(before);
});
it('uses a strict confidence threshold and explicitly includes or excludes null', async () => {
  const elements = await fixture();
  const filters = { ...DEFAULT_ELEMENT_FILTERS, confidenceBelow: 0.7 };
  expect(filterElements(elements, filters).map((el) => el.id)).toEqual(['low', 'null']);
  expect(
    filterElements(elements, { ...filters, includeUnknownConfidence: false }).map((el) => el.id),
  ).toEqual(['low']);
  expect(
    filterElements(elements, { ...filters, types: ['door'], includeUnknownConfidence: false }),
  ).toEqual([]);
  expect(
    filterElements(elements, {
      ...filters,
      confidenceBelow: null,
      includeUnknownConfidence: false,
    }),
  ).toEqual(elements);
});
