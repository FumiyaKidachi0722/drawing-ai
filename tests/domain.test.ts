import { describe, expect, it } from 'vitest';

import { analyzeDrawing } from '@/features/drawing-analysis/application/analyze-drawing';
import { bboxStyle } from '@/features/drawing-analysis/domain/drawing-analysis';
import {
  BoundingBoxSchema,
  DrawingAnalysisSchema,
} from '@/features/drawing-analysis/domain/drawing-analysis.schema';
import { TestDrawingAnalyzer } from '@/features/drawing-analysis/infrastructure/ai/test-drawing-analyzer';
import { matchesSignature, MAX_FILE_SIZE, validateFile } from '@/lib/file/validation';

const input = { imageBase64: '', mimeType: 'image/png', pageNumber: 3 };
describe('domain contract', () => {
  it('validates test provider and preserves requested page', async () => {
    const result = await analyzeDrawing(new TestDrawingAnalyzer(), input);
    expect(result.pageNumber).toBe(3);
    expect(DrawingAnalysisSchema.safeParse(result).success).toBe(true);
  });
  it('rejects invalid coordinates, overflow, duplicate ids and invalid confidence', async () => {
    expect(BoundingBoxSchema.safeParse({ x: -1, y: 0, width: 1, height: 1 }).success).toBe(false);
    const result = await new TestDrawingAnalyzer().analyze(input);
    result.elements[0].bbox.width = 0.9;
    expect(DrawingAnalysisSchema.safeParse(result).success).toBe(false);
    result.elements[0].bbox.width = 0.1;
    result.elements.push(result.elements[0]);
    expect(DrawingAnalysisSchema.safeParse(result).success).toBe(false);
    result.elements.pop();
    result.elements[0].confidence = 1.1;
    expect(DrawingAnalysisSchema.safeParse(result).success).toBe(false);
  });
  it('rejects provider page mismatch', async () => {
    const result = await new TestDrawingAnalyzer().analyze(input);
    await expect(
      analyzeDrawing({ analyze: async () => ({ ...result, pageNumber: 1 }) }, input),
    ).rejects.toThrow('ページ番号');
  });
  it('uses image-relative percentages', () => {
    expect(bboxStyle({ x: 0.2, y: 0.3, width: 0.25, height: 0.08 })).toEqual({
      left: '20%',
      top: '30%',
      width: '25%',
      height: '8%',
    });
  });
});
describe('file validation', () => {
  it.each(['application/pdf', 'image/png', 'image/jpeg'])('accepts %s', (type) => {
    expect(validateFile({ type, size: 1024 })).toBeNull();
  });
  it('rejects unsupported, empty and oversize files', () => {
    for (const file of [
      { type: 'text/plain', size: 2 },
      { type: 'image/png', size: 0 },
      { type: 'image/png', size: MAX_FILE_SIZE + 1 },
    ]) {
      expect(validateFile(file)).not.toBeNull();
    }
  });
  it('rejects PDF at API and MIME spoofing', () => {
    expect(validateFile({ type: 'application/pdf', size: 10 }, true)).not.toBeNull();
    expect(matchesSignature(new Uint8Array([1, 2, 3]), 'image/png')).toBe(false);
    expect(matchesSignature(new Uint8Array([255, 216, 255]), 'image/jpeg')).toBe(true);
  });
});
