import type { AnalysisView } from '../domain/analysis-view';
import type { DrawingAnalysis } from '../domain/drawing-analysis';
import { DrawingAnalysisSchema } from '../domain/drawing-analysis.schema';
import { type AnalysisPart, mergeAnalyses } from '../domain/merge-analyses';

export type AnalysisJob = {
  id: string;
  view: AnalysisView;
  run: (signal: AbortSignal) => Promise<DrawingAnalysis>;
};
export type AnalysisRegion = {
  id: string;
  label: string;
  view: AnalysisView;
  status: 'pending' | 'running' | 'succeeded' | 'failed' | 'cancelled';
  elementCount: number | null;
  error: string | null;
};
export type AnalysisProgress = { completed: number; total: number; regions: AnalysisRegion[] };
export class AnalysisRequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
/** Full-page context first, then at most two tile requests at a time. */
export async function analyzePageJobs(
  jobs: AnalysisJob[],
  pageNumber: number,
  signal: AbortSignal,
  onProgress: (progress: AnalysisProgress) => void,
) {
  if (jobs.length === 0 || jobs[0].view.kind !== 'overview') {
    throw new Error('全体画像が必要です。');
  }
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort, { once: true });
  if (signal.aborted) {
    controller.abort();
  }
  const parts: (AnalysisPart | undefined)[] = new Array(jobs.length);
  const failures: string[] = new Array(jobs.length);
  const regions: AnalysisRegion[] = jobs.map((job, index) => ({
    id: job.id,
    label: index === 0 ? 'ページ全体' : `タイル ${index}`,
    view: job.view,
    status: 'pending',
    elementCount: null,
    error: null,
  }));
  function report() {
    onProgress({
      completed: regions.filter((r) => r.status === 'succeeded' || r.status === 'failed').length,
      total: jobs.length,
      regions: regions.map((region) => ({ ...region })),
    });
  }
  let fatal: Error | undefined;
  let firstError: Error | undefined;
  async function run(index: number) {
    controller.signal.throwIfAborted();
    const job = jobs[index];
    regions[index].status = 'running';
    report();
    try {
      const result = DrawingAnalysisSchema.parse(await job.run(controller.signal));
      if (result.pageNumber !== pageNumber) {
        throw new Error('解析結果のページ番号が一致しません。');
      }
      parts[index] = { id: job.id, view: job.view, analysis: result };
      regions[index].status = 'succeeded';
      regions[index].elementCount = result.elements.length;
    } catch (error) {
      if (controller.signal.aborted) {
        regions[index].status = 'cancelled';
        throw error;
      }
      const message = error instanceof Error ? error.message : '解析に失敗しました。';
      regions[index].status = 'failed';
      regions[index].error = message;
      firstError ??= new Error(message);
      failures[index] = `${index === 0 ? 'ページ全体' : `タイル ${index}`}の解析に失敗: ${message}`;
      if (error instanceof AnalysisRequestError && [401, 403, 429, 503].includes(error.status)) {
        fatal = error;
        controller.abort();
      }
    } finally {
      report();
    }
  }
  try {
    report();
    await run(0);
    let next = 1;
    async function worker() {
      while (next < jobs.length && !controller.signal.aborted) {
        await run(next++);
      }
    }
    // Wait for both workers to finish or abort before releasing browser image resources.
    const workers = await Promise.allSettled([worker(), worker()]);
    signal.throwIfAborted();
    if (fatal) {
      throw fatal;
    }
    const rejected = workers.find((result) => result.status === 'rejected');
    if (rejected?.status === 'rejected') {
      throw rejected.reason;
    }
    const successful = parts.filter((part): part is AnalysisPart => part !== undefined);
    if (successful.length === 0) {
      throw firstError ?? new Error('解析結果がありません。');
    }
    const warnings = failures.filter(Boolean);
    if (warnings.length > 0) {
      warnings.unshift('一部の領域を解析できませんでした。結果は不完全です。再解析してください。');
    }
    return mergeAnalyses(successful, pageNumber, warnings);
  } finally {
    signal.removeEventListener('abort', abort);
  }
}
