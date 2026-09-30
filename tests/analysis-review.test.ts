import { expect, it } from 'vitest';

import { reviewReasons } from '@/features/drawing-analysis/domain/analysis-review';
import { TestDrawingAnalyzer } from '@/features/drawing-analysis/infrastructure/ai/test-drawing-analyzer';

it('does not flag optional missing room numbers or area as failed detection', async () => {
  const analysis = await new TestDrawingAnalyzer().analyze({
    imageBase64: '',
    mimeType: 'image/png',
    pageNumber: 1,
  });
  const element = { ...analysis.elements[0], type: 'room' as const, confidence: 0.7 };
  expect(reviewReasons(element)).toEqual(['室名が未取得です']);
  element.properties.roomName = '会議室';
  expect(reviewReasons(element)).toEqual([]);
  expect(reviewReasons({ ...element, type: 'dimension' })).toEqual(['寸法値が未取得です']);
  expect(reviewReasons({ ...element, type: 'unknown', confidence: 0.5 })).toHaveLength(2);
});
