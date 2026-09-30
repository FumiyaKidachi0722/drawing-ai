import {
  type AnalysisJob,
  type AnalysisProgress,
  AnalysisRequestError,
  analyzePageJobs,
} from '@/features/drawing-analysis/application/analyze-page';
import { ANALYSIS_REQUEST_TIMEOUT_MS } from '@/features/drawing-analysis/domain/analysis-timeouts';
import {
  type AnalysisView,
  FULL_PAGE_BOUNDS,
} from '@/features/drawing-analysis/domain/analysis-view';
import { DrawingAnalysisSchema } from '@/features/drawing-analysis/domain/drawing-analysis.schema';
import { createTiles, type ImageRegion } from '@/features/drawing-analysis/domain/tiles';
import { validateFile } from '@/lib/file/validation';
import { canvasToBlob } from '@/lib/pdf/render-page-to-image';

import { OVERVIEW_EDGE } from './render-limits';

async function cropImage(bitmap: ImageBitmap, region: ImageRegion, scale = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(region.width * scale));
  canvas.height = Math.max(1, Math.round(region.height * scale));
  try {
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Canvas を利用できません。');
    }
    context.drawImage(
      bitmap,
      region.x,
      region.y,
      region.width,
      region.height,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    return await canvasToBlob(canvas);
  } finally {
    canvas.width = canvas.height = 0;
  }
}
export async function requestAnalysis(
  blob: Blob,
  view: AnalysisView,
  pageNumber: number,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const invalid = validateFile(blob, true);
  if (invalid) {
    throw new Error(invalid);
  }
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(abort, ANALYSIS_REQUEST_TIMEOUT_MS);
  try {
    const form = new FormData();
    form.append('image', blob, 'page.png');
    form.append('pageNumber', String(pageNumber));
    form.append('view', JSON.stringify(view));
    const response = await fetch('/api/analyze', {
      method: 'POST',
      body: form,
      signal: controller.signal,
    });
    const data: unknown = await response.json();
    if (!response.ok) {
      const message =
        typeof data === 'object' &&
        data !== null &&
        'error' in data &&
        typeof data.error === 'string'
          ? data.error
          : '解析に失敗しました。';
      throw new AnalysisRequestError(message, response.status);
    }
    return DrawingAnalysisSchema.parse(data);
  } catch (error) {
    signal.throwIfAborted();
    if (controller.signal.aborted) {
      throw new Error(
        '解析サーバーからの応答が11分30秒以内に届きませんでした。接続状況やサーバーの実行時間制限を確認してください。',
      );
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}
export async function analyzePageImage(
  blob: Blob,
  pageNumber: number,
  signal: AbortSignal,
  onProgress: (progress: AnalysisProgress) => void,
) {
  signal.throwIfAborted();
  const bitmap = await createImageBitmap(blob);
  try {
    signal.throwIfAborted();
    const tiles = createTiles(bitmap.width, bitmap.height);
    const overview: AnalysisView = { kind: 'overview', bounds: FULL_PAGE_BOUNDS };
    const jobs: AnalysisJob[] = [
      {
        id: 'overview',
        view: overview,
        run: async (jobSignal) => {
          jobSignal.throwIfAborted();
          const image = await cropImage(
            bitmap,
            { x: 0, y: 0, width: bitmap.width, height: bitmap.height },
            Math.min(1, OVERVIEW_EDGE / Math.max(bitmap.width, bitmap.height)),
          );
          return requestAnalysis(image, overview, pageNumber, jobSignal);
        },
      },
      ...tiles.map((tile) => {
        const view: AnalysisView = { kind: 'tile', bounds: tile.bounds };
        return {
          id: tile.id,
          view,
          run: async (jobSignal: AbortSignal) => {
            jobSignal.throwIfAborted();
            return requestAnalysis(
              await cropImage(bitmap, tile.pixels),
              view,
              pageNumber,
              jobSignal,
            );
          },
        };
      }),
    ];
    return await analyzePageJobs(jobs, pageNumber, signal, onProgress);
  } finally {
    bitmap.close();
  }
}
