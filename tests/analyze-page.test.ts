import { expect, it, vi } from 'vitest';

import {
  type AnalysisJob,
  AnalysisRequestError,
  analyzePageJobs,
} from '@/features/drawing-analysis/application/analyze-page';
import { FULL_PAGE_BOUNDS } from '@/features/drawing-analysis/domain/analysis-view';
import { TestDrawingAnalyzer } from '@/features/drawing-analysis/infrastructure/ai/test-drawing-analyzer';

const result = () =>
  new TestDrawingAnalyzer().analyze({ imageBase64: '', mimeType: 'image/png', pageNumber: 1 });
function job(id: string, run: AnalysisJob['run'] = result): AnalysisJob {
  return {
    id,
    view: { kind: id === 'overview' ? 'overview' : 'tile', bounds: FULL_PAGE_BOUNDS },
    run,
  };
}
it('runs overview first and limits in-flight tiles to two with complete progress', async () => {
  let running = 0;
  let max = 0;
  const started: string[] = [];
  const progress = vi.fn();
  const jobs = ['overview', 'a', 'b', 'c', 'd'].map((id) =>
    job(id, async () => {
      started.push(id);
      running++;
      max = Math.max(max, running);
      await new Promise((resolve) => setTimeout(resolve, 2));
      running--;
      return result();
    }),
  );
  const analysis = await analyzePageJobs(jobs, 1, new AbortController().signal, progress);
  expect(started[0]).toBe('overview');
  expect(max).toBe(2);
  expect(analysis.elements).toHaveLength(1);
  expect(progress).toHaveBeenLastCalledWith(
    expect.objectContaining({
      completed: 5,
      total: 5,
      regions: expect.arrayContaining([
        expect.objectContaining({ id: 'overview', status: 'succeeded', elementCount: 1 }),
      ]),
    }),
  );
});
it('retains successful regions and flags incomplete results', async () => {
  const progress = vi.fn();
  const analysis = await analyzePageJobs(
    [
      job('overview'),
      job('a', async () => {
        throw new Error('timeout');
      }),
      job('b'),
    ],
    1,
    new AbortController().signal,
    progress,
  );
  expect(analysis.elements).toHaveLength(1);
  expect(analysis.warnings.join(' ')).toContain('不完全');
  expect(analysis.warnings.join(' ')).toContain('timeout');
  expect(progress).toHaveBeenLastCalledWith(
    expect.objectContaining({
      regions: expect.arrayContaining([
        expect.objectContaining({
          id: 'a',
          status: 'failed',
          error: 'timeout',
          elementCount: null,
        }),
      ]),
    }),
  );
});
it('can recover with tiles if overview fails', async () => {
  const analysis = await analyzePageJobs(
    [
      job('overview', async () => {
        throw new Error('invalid output');
      }),
      job('a'),
    ],
    1,
    new AbortController().signal,
    vi.fn(),
  );
  expect(analysis.summary).toContain('タイル解析結果');
  expect(analysis.elements).toHaveLength(1);
});
it('does not silently accept all failed regions or incorrect page numbers', async () => {
  await expect(
    analyzePageJobs(
      [job('overview', async () => ({ ...(await result()), pageNumber: 2 }))],
      1,
      new AbortController().signal,
      vi.fn(),
    ),
  ).rejects.toThrow('ページ番号');
});
it.each([401, 403, 429, 503])(
  'stops after provider error %i instead of charging for more requests',
  async (status) => {
    const tile = vi.fn(result);
    await expect(
      analyzePageJobs(
        [
          job('overview', async () => {
            throw new AnalysisRequestError('stop', status);
          }),
          job('a', tile),
        ],
        1,
        new AbortController().signal,
        vi.fn(),
      ),
    ).rejects.toThrow('stop');
    expect(tile).not.toHaveBeenCalled();
  },
);
it('aborts active tiles and does not start queued jobs or return partial data', async () => {
  const controller = new AbortController();
  const queued = vi.fn(result);
  let started = 0;
  const progress = vi.fn();
  const pending: AnalysisJob['run'] = async (signal) => {
    started++;
    return new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), {
        once: true,
      });
    });
  };
  const work = analyzePageJobs(
    [job('overview'), job('a', pending), job('b', pending), job('c', queued)],
    1,
    controller.signal,
    progress,
  );
  const rejected = expect(work).rejects.toMatchObject({ name: 'AbortError' });
  await vi.waitFor(() => expect(started).toBe(2));
  controller.abort();
  await rejected;
  expect(queued).not.toHaveBeenCalled();
  expect(
    progress.mock.lastCall?.[0].regions.map((region: { status: string }) => region.status),
  ).toEqual(['succeeded', 'cancelled', 'cancelled', 'pending']);
});
it('makes no request if already cancelled', async () => {
  const controller = new AbortController();
  controller.abort();
  const run = vi.fn(result);
  await expect(
    analyzePageJobs([job('overview', run)], 1, controller.signal, vi.fn()),
  ).rejects.toMatchObject({ name: 'AbortError' });
  expect(run).not.toHaveBeenCalled();
});
