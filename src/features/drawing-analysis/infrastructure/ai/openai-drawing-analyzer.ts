import 'server-only';

import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';

import { AI_ANALYSIS_TIMEOUT_MS } from '../../domain/analysis-timeouts';
import {
  DrawingAnalysisOutputSchema,
  DrawingAnalysisSchema,
} from '../../domain/drawing-analysis.schema';
import { DRAWING_ANALYSIS_PROMPT } from './drawing-analysis-prompt';
import { AnalysisError, type AnalyzeInput, type DrawingAnalyzer } from './drawing-analyzer';

export class OpenAIDrawingAnalyzer implements DrawingAnalyzer {
  async analyze(input: AnalyzeInput) {
    if (!process.env.OPENAI_API_KEY) {
      throw new AnalysisError('OPENAI_API_KEY が設定されていません。', 503);
    }
    const client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      timeout: AI_ANALYSIS_TIMEOUT_MS,
      maxRetries: 0,
    });
    try {
      const response = await client.responses.parse(
        {
          model: process.env.OPENAI_MODEL || 'gpt-6-luna',
          store: false,
          instructions: DRAWING_ANALYSIS_PROMPT,
          input: [
            {
              role: 'user',
              content: [
                {
                  type: 'input_text',
                  text: `この建築図面の ${input.pageNumber} ページの${input.view?.kind === 'tile' ? '拡大タイル' : '全体画像'}を解析してください。pageNumber は ${input.pageNumber} としてください。`,
                },
                {
                  type: 'input_image',
                  image_url: `data:${input.mimeType};base64,${input.imageBase64}`,
                  detail: 'high',
                },
              ],
            },
          ],
          text: { format: zodTextFormat(DrawingAnalysisOutputSchema, 'drawing_analysis') },
        },
        { signal: input.signal },
      );
      if (response.status !== 'completed' || !response.output_parsed) {
        throw new AnalysisError(
          'AI が有効な解析結果を返しませんでした。拒否または出力上限の可能性があります。',
        );
      }
      return DrawingAnalysisSchema.parse(response.output_parsed);
    } catch (error) {
      if (error instanceof AnalysisError) {
        throw error;
      }
      if (error instanceof OpenAI.APIConnectionTimeoutError) {
        throw new AnalysisError(
          'この画像のAI解析が10分以内に完了しませんでした。対象範囲を小さくして再度お試しください。',
          504,
        );
      }
      if (error instanceof OpenAI.APIError && [400, 401, 403, 404].includes(error.status ?? 0)) {
        throw new AnalysisError('AI の認証またはモデル設定を確認してください。', 503);
      }
      if (error instanceof OpenAI.APIError && error.status === 429) {
        throw new AnalysisError('AI の利用上限に達しました。時間をおいてお試しください。', 429);
      }
      throw new AnalysisError(
        'AI との通信または解析結果の検証に失敗しました。設定を確認して再度お試しください。',
      );
    }
  }
}
