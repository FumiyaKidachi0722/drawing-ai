import { DrawingAnalysisSchema } from '../domain/drawing-analysis.schema';
import {
  AnalysisError,
  type AnalyzeInput,
  type DrawingAnalyzer,
} from '../infrastructure/ai/drawing-analyzer';

export async function analyzeDrawing(analyzer: DrawingAnalyzer, input: AnalyzeInput) {
  const result = DrawingAnalysisSchema.parse(await analyzer.analyze(input));
  if (result.pageNumber !== input.pageNumber) {
    throw new AnalysisError('解析結果のページ番号が一致しません。');
  }
  return result;
}
