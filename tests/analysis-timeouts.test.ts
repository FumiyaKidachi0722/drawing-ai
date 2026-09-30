// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';

import { maxDuration } from '@/app/api/analyze/route';
import { ANALYSIS_REQUEST_TIMEOUT_MS } from '@/features/drawing-analysis/domain/analysis-timeouts';
import { FULL_PAGE_BOUNDS } from '@/features/drawing-analysis/domain/analysis-view';
import { requestAnalysis } from '@/lib/image/analyze-page-image';

const result = { documentType: 'unknown', pageNumber: 1, summary: '', elements: [], warnings: [] };
const blob = new Blob(['image'], { type: 'image/png' });
const view = { kind: 'overview' as const, bounds: FULL_PAGE_BOUNDS };
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function pendingFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      (_url, options: RequestInit) =>
        new Promise((_resolve, reject) => {
          options.signal?.addEventListener('abort', () => reject(options.signal?.reason), {
            once: true,
          });
        }),
    ),
  );
}
it('keeps waiting past the old browser deadline and accepts a delayed result', async () => {
  vi.useFakeTimers();
  vi.stubGlobal(
    'fetch',
    vi.fn(
      (_url, options: RequestInit) =>
        new Promise((resolve, reject) => {
          options.signal?.addEventListener('abort', () => reject(options.signal?.reason), {
            once: true,
          });
          setTimeout(() => resolve(Response.json(result)), 120_000);
        }),
    ),
  );
  const promise = requestAnalysis(blob, view, 1, new AbortController().signal);
  const assertion = expect(promise).resolves.toEqual(result);
  await vi.advanceTimersByTimeAsync(120_000);
  await assertion;
  expect(vi.getTimerCount()).toBe(0);
});
it('eventually aborts a stalled request after the route deadline', async () => {
  vi.useFakeTimers();
  pendingFetch();
  expect(ANALYSIS_REQUEST_TIMEOUT_MS).toBeGreaterThan(maxDuration * 1000);
  const assertion = expect(
    requestAnalysis(blob, view, 1, new AbortController().signal),
  ).rejects.toThrow('11分30秒');
  await vi.advanceTimersByTimeAsync(ANALYSIS_REQUEST_TIMEOUT_MS);
  await assertion;
  expect(vi.getTimerCount()).toBe(0);
});
it('lets the user cancel immediately during the extended wait', async () => {
  vi.useFakeTimers();
  pendingFetch();
  const controller = new AbortController();
  const assertion = expect(requestAnalysis(blob, view, 1, controller.signal)).rejects.toMatchObject(
    { name: 'AbortError' },
  );
  await vi.advanceTimersByTimeAsync(90_000);
  controller.abort();
  await assertion;
  expect(vi.getTimerCount()).toBe(0);
});
