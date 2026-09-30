import type { AnalysisView } from '../../domain/analysis-view';
import type { DrawingAnalysis } from '../../domain/drawing-analysis';

export type AnalyzeInput = {
  imageBase64: string;
  mimeType: string;
  pageNumber: number;
  view?: AnalysisView;
  signal?: AbortSignal;
};
export interface DrawingAnalyzer {
  analyze(input: AnalyzeInput): Promise<DrawingAnalysis>;
}
export class AnalysisError extends Error {
  constructor(
    message: string,
    public status = 502,
  ) {
    super(message);
  }
}
