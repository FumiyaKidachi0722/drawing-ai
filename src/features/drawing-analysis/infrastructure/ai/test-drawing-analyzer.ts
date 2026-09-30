import type { DrawingAnalysis } from '../../domain/drawing-analysis';
import { DrawingAnalysisSchema } from '../../domain/drawing-analysis.schema';
import type { AnalyzeInput, DrawingAnalyzer } from './drawing-analyzer';

export class TestDrawingAnalyzer implements DrawingAnalyzer {
  async analyze(input: AnalyzeInput): Promise<DrawingAnalysis> {
    const result = DrawingAnalysisSchema.parse({
      documentType: 'architectural_drawing',
      pageNumber: input.pageNumber,
      summary: 'Test drawing — 壁記号の固定サンプル',
      elements: [
        {
          id: 'test-wall-01',
          type: 'wall',
          label: 'W-01',
          rawText: 'W-01 GB-R 12.5',
          bbox: { x: 0.2, y: 0.3, width: 0.25, height: 0.08 },
          properties: {
            material: 'GB-R',
            thicknessMm: 12.5,
            dimensionMm: null,
            roomName: null,
            roomNumber: null,
            areaSqm: null,
            normalizedText: null,
          },
          confidence: 0.9,
          notes: null,
        },
      ],
      warnings: ['Test Provider の固定結果です。画像の内容は解析していません。'],
    });
    if (input.view?.kind === 'tile') {
      const region = input.view.bounds;
      result.elements = result.elements
        .filter((element) => {
          const box = element.bbox;
          return (
            box.x >= region.x &&
            box.y >= region.y &&
            box.x + box.width <= region.x + region.width + 1e-6 &&
            box.y + box.height <= region.y + region.height + 1e-6
          );
        })
        .map((element) => ({
          ...element,
          bbox: {
            x: (element.bbox.x - region.x) / region.width,
            y: (element.bbox.y - region.y) / region.height,
            width: element.bbox.width / region.width,
            height: element.bbox.height / region.height,
          },
        }));
    }
    return result;
  }
}
