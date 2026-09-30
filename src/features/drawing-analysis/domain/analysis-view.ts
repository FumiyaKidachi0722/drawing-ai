import { z } from 'zod';

import { BoundingBoxSchema } from './drawing-analysis.schema';

export const FULL_PAGE_BOUNDS = { x: 0, y: 0, width: 1, height: 1 } as const;
export const AnalysisViewSchema = z
  .object({
    kind: z.enum(['overview', 'tile']),
    bounds: BoundingBoxSchema,
  })
  .superRefine((view, ctx) => {
    const { x, y, width, height } = view.bounds;
    if (width <= 0 || height <= 0 || x + width > 1.000001 || y + height > 1.000001) {
      ctx.addIssue({ code: 'custom', message: 'Invalid crop bounds' });
    }
    if (view.kind === 'overview' && (x !== 0 || y !== 0 || width !== 1 || height !== 1)) {
      ctx.addIssue({ code: 'custom', message: 'Overview must cover the entire page' });
    }
  });
export type AnalysisView = z.infer<typeof AnalysisViewSchema>;
