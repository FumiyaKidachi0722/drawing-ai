import type { z } from 'zod';

import type {
  BoundingBoxSchema,
  DrawingAnalysisSchema,
  DrawingElementSchema,
} from './drawing-analysis.schema';

export type DrawingAnalysis = z.infer<typeof DrawingAnalysisSchema>;
export type DrawingElement = z.infer<typeof DrawingElementSchema>;
export type DrawingElementType = DrawingElement['type'];
export type BoundingBox = z.infer<typeof BoundingBoxSchema>;
export function bboxStyle(box: BoundingBox) {
  return {
    left: `${box.x * 100}%`,
    top: `${box.y * 100}%`,
    width: `${box.width * 100}%`,
    height: `${box.height * 100}%`,
  };
}
export function serializeAnalysis(analysis: DrawingAnalysis) {
  return JSON.stringify(analysis, null, 2);
}
