import { analyzeDrawing } from '@/features/drawing-analysis/application/analyze-drawing';
import {
  type AnalysisView,
  AnalysisViewSchema,
} from '@/features/drawing-analysis/domain/analysis-view';
import { resolveProviderStatus } from '@/features/drawing-analysis/domain/provider-mode';
import { AnalysisError } from '@/features/drawing-analysis/infrastructure/ai/drawing-analyzer';
import { OpenAIDrawingAnalyzer } from '@/features/drawing-analysis/infrastructure/ai/openai-drawing-analyzer';
import { TestDrawingAnalyzer } from '@/features/drawing-analysis/infrastructure/ai/test-drawing-analyzer';
import { matchesSignature, MAX_IMAGE_SIZE, validateFile } from '@/lib/file/validation';

export const runtime = 'nodejs';
// Statically analyzable deployment limit: 10-minute AI budget + response overhead.
export const maxDuration = 660;
export async function POST(request: Request) {
  try {
    // Limit the body while streaming, including requests without Content-Length.
    const reader = request.body?.getReader();
    if (!reader) {
      throw new AnalysisError('画像が必要です。', 400);
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      size += value.length;
      if (size > MAX_IMAGE_SIZE + 64 * 1024) {
        await reader.cancel();
        throw new AnalysisError('送信サイズが上限を超えています。', 413);
      }
      chunks.push(value);
    }
    const body = Buffer.concat(chunks);
    let form: FormData;
    try {
      form = await new Response(body, {
        headers: { 'Content-Type': request.headers.get('content-type') || '' },
      }).formData();
    } catch {
      throw new AnalysisError('multipart/form-data で送信してください。', 400);
    }
    const image = form.get('image');
    const rawPage = form.get('pageNumber');
    if (!(image instanceof File)) {
      throw new AnalysisError('画像が必要です。', 400);
    }
    if (
      typeof rawPage !== 'string' ||
      !/^[1-9]\d*$/.test(rawPage) ||
      !Number.isSafeInteger(Number(rawPage))
    ) {
      throw new AnalysisError('ページ番号が不正です。', 400);
    }
    const rawView = form.get('view');
    let view: AnalysisView | undefined;
    if (rawView !== null) {
      try {
        if (typeof rawView !== 'string') {
          throw new Error('Invalid view');
        }
        view = AnalysisViewSchema.parse(JSON.parse(rawView));
      } catch {
        throw new AnalysisError('画像領域の指定が不正です。', 400);
      }
    }
    const error = validateFile(image, true);
    if (error) {
      throw new AnalysisError(error, 400);
    }
    const bytes = new Uint8Array(await image.arrayBuffer());
    if (!matchesSignature(bytes, image.type)) {
      throw new AnalysisError('画像の内容と形式が一致しません。', 400);
    }
    const provider = resolveProviderStatus(process.env.DRAWING_ANALYZER_PROVIDER);
    if (provider === 'invalid') {
      throw new AnalysisError('Provider の設定が不正です。', 503);
    }
    const analyzer =
      provider === 'openai' ? new OpenAIDrawingAnalyzer() : new TestDrawingAnalyzer();
    const result = await analyzeDrawing(analyzer, {
      imageBase64: Buffer.from(bytes).toString('base64'),
      mimeType: image.type,
      pageNumber: Number(rawPage),
      view,
      signal: request.signal,
    });
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof AnalysisError
            ? error.message
            : '解析結果の検証に失敗しました。再度お試しください。',
      },
      { status: error instanceof AnalysisError ? error.status : 502 },
    );
  }
}
