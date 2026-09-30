import { z } from 'zod';

export const elementTypes = [
  'wall',
  'room',
  'dimension',
  'material',
  'annotation',
  'symbol',
  'unknown',
  'door',
  'window',
  'wall_tag',
  'grid',
  'detail',
  'schedule',
  'title_block',
] as const;
const unit = z.number().min(0).max(1);
export const BoundingBoxSchema = z.object({ x: unit, y: unit, width: unit, height: unit });
export const ElementPropertiesSchema = z.object({
  material: z.string().nullable(),
  thicknessMm: z.number().nonnegative().nullable(),
  dimensionMm: z.number().nonnegative().nullable(),
  roomName: z.string().nullable(),
  roomNumber: z.string().nullable(),
  areaSqm: z.number().nonnegative().nullable(),
  normalizedText: z.string().nullable(),
});
// Provider fields are required and nullable for strict Structured Outputs.
export const DrawingElementSchema = z.object({
  id: z.string().min(1),
  type: z.enum(elementTypes),
  label: z.string().nullable(),
  rawText: z
    .string()
    .nullable()
    .describe(
      'OCR transcription, preserving original spelling, case, whitespace and line breaks. Never normalize.',
    ),
  bbox: BoundingBoxSchema,
  properties: ElementPropertiesSchema,
  confidence: unit
    .nullable()
    .describe('AI self-reported confidence, not a calibrated probability or verified accuracy.'),
  notes: z.string().nullable(),
});
export const DrawingAnalysisOutputSchema = z.object({
  documentType: z.enum(['architectural_drawing', 'unknown']),
  pageNumber: z.number().int().positive(),
  summary: z.string(),
  elements: z.array(DrawingElementSchema),
  warnings: z.array(z.string()),
});
export const DrawingAnalysisSchema = DrawingAnalysisOutputSchema.superRefine((value, ctx) => {
  const ids = new Set<string>();
  value.elements.forEach((el, i) => {
    if (ids.has(el.id)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Duplicate element id',
        path: ['elements', i, 'id'],
      });
    }
    ids.add(el.id);
    if (el.bbox.x + el.bbox.width > 1.000001 || el.bbox.y + el.bbox.height > 1.000001) {
      ctx.addIssue({
        code: 'custom',
        message: 'Bounding box exceeds image',
        path: ['elements', i, 'bbox'],
      });
    }
  });
});
