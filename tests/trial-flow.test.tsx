import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type ComponentProps, useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import { AnalysisPanel as ControlledAnalysisPanel } from '@/components/analysis/analysis-panel';
import { DEFAULT_ELEMENT_FILTERS, filterElements } from '@/components/analysis/element-filters';
import { WorkflowGuide } from '@/components/analysis/workflow-guide';
import { DrawingSession, useDrawingSession } from '@/components/drawing/drawing-session';
import { SampleTrialButton } from '@/components/drawing/sample-trial-button';
import {
  ProviderBadge,
  ProviderNotice,
  ProviderStatusProvider,
} from '@/components/provider/provider-status';
import { TestDrawingAnalyzer } from '@/features/drawing-analysis/infrastructure/ai/test-drawing-analyzer';

// jsdom's Blob has no arrayBuffer(); browsers do, and the sample loader relies on it.
if (!('arrayBuffer' in Blob.prototype)) {
  Object.defineProperty(Blob.prototype, 'arrayBuffer', {
    value(this: Blob) {
      return new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(this);
      });
    },
  });
}
const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

afterEach(() => {
  vi.unstubAllGlobals();
  push.mockReset();
});

function mockProviderApi(provider: string | null) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/provider') {
        if (provider === null) {
          throw new TypeError('network down');
        }
        return Response.json({ provider });
      }
      throw new Error(`unexpected request ${url}`);
    }),
  );
}
function AnalysisPanel(
  props: Omit<
    ComponentProps<typeof ControlledAnalysisPanel>,
    'filters' | 'onFiltersChange' | 'visibleElements'
  >,
) {
  const [filters, setFilters] = useState(DEFAULT_ELEMENT_FILTERS);
  return (
    <ControlledAnalysisPanel
      {...props}
      filters={filters}
      onFiltersChange={setFilters}
      visibleElements={filterElements(props.analysis?.elements ?? [], filters)}
    />
  );
}
async function fixedAnalysis() {
  return new TestDrawingAnalyzer().analyze({
    imageBase64: '',
    mimeType: 'image/png',
    pageNumber: 1,
  });
}

it.each([
  ['test', '固定サンプル（Test Provider）', /実AIの結果ではありません/],
  ['openai', '実API（OpenAI連携）', /API利用料が発生/],
  ['invalid', 'Provider設定エラー', /DRAWING_ANALYZER_PROVIDER/],
])('always shows whether the analyzer is %s', async (provider, badge, notice) => {
  mockProviderApi(provider);
  render(
    <ProviderStatusProvider>
      <ProviderBadge />
      <ProviderNotice />
    </ProviderStatusProvider>,
  );
  expect(screen.getByTestId('provider-badge')).toHaveTextContent('モード確認中');
  await waitFor(() => expect(screen.getByTestId('provider-badge')).toHaveTextContent(badge));
  expect(screen.getByTestId('provider-badge')).toHaveAttribute('data-provider', provider);
  expect(screen.getByTestId('provider-notice')).toHaveTextContent(notice);
});

it('does not guess the mode when the server cannot be reached', async () => {
  mockProviderApi(null);
  render(
    <ProviderStatusProvider>
      <ProviderBadge />
      <ProviderNotice />
    </ProviderStatusProvider>,
  );
  await waitFor(() => expect(screen.getByTestId('provider-badge')).toHaveTextContent('モード不明'));
  expect(screen.getByTestId('provider-badge')).not.toHaveTextContent('固定サンプル');
  expect(screen.getByTestId('provider-badge')).not.toHaveTextContent('実API');
});

it('labels the result source so a fixed sample is never mistaken for real AI', async () => {
  const analysis = await fixedAnalysis();
  const { rerender } = render(
    <AnalysisPanel
      analysis={analysis}
      provider="test"
      selected={null}
      onSelect={vi.fn()}
      onSave={vi.fn()}
    />,
  );
  expect(screen.getByTestId('result-source')).toHaveTextContent(
    '固定サンプルの結果です。実AIの結果ではありません。',
  );
  rerender(
    <AnalysisPanel
      analysis={analysis}
      provider="openai"
      selected={null}
      onSelect={vi.fn()}
      onSave={vi.fn()}
    />,
  );
  expect(screen.getByTestId('result-source')).toHaveTextContent('実API（OpenAI）の結果です。');
  expect(screen.getByTestId('result-source')).not.toHaveTextContent('固定サンプル');
});

it('explains the empty state and how to start editing a candidate', async () => {
  const { rerender } = render(
    <AnalysisPanel
      analysis={null}
      provider="test"
      selected={null}
      onSelect={vi.fn()}
      onSave={vi.fn()}
    />,
  );
  expect(screen.getByText(/結果は決まった1件（壁記号 W-01）/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'JSON Export' })).toBeDisabled();
  const analysis = await fixedAnalysis();
  rerender(
    <AnalysisPanel
      analysis={analysis}
      provider="test"
      selected={null}
      onSelect={vi.fn()}
      onSave={vi.fn()}
    />,
  );
  expect(screen.getByText(/候補をクリックすると/)).toBeVisible();
  expect(screen.queryByRole('button', { name: '変更を保存' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'JSON Export' })).toBeEnabled();
});

it('opens the editor directly under the selected candidate and points to JSON Export after saving', async () => {
  const analysis = await fixedAnalysis();
  const save = vi.fn();
  render(
    <AnalysisPanel
      analysis={analysis}
      provider="test"
      selected="test-wall-01"
      onSelect={vi.fn()}
      onSave={save}
    />,
  );
  const item = screen.getByRole('button', { name: /AI confidence/ });
  const entry = item.closest('.result-entry');
  expect(entry).toContainElement(screen.getByRole('button', { name: '変更を保存' }));
  expect(screen.queryByText(/候補をクリックすると/)).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('label'), { target: { value: 'W-02' } });
  fireEvent.click(screen.getByRole('button', { name: '変更を保存' }));
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ label: 'W-02' }));
  expect(screen.getByText(/この画面内のみ.*JSON Export/)).toBeVisible();
});

it('marks the current step of the procedure', () => {
  const { rerender } = render(<WorkflowGuide step={1} />);
  expect(screen.getByText(/「解析開始」を押すと/)).toBeVisible();
  expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('解析する');
  rerender(<WorkflowGuide step={1} busy />);
  expect(screen.getByText(/解析中です/)).toBeVisible();
  rerender(<WorkflowGuide step={2} />);
  expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('候補を確認');
  rerender(<WorkflowGuide step={3} />);
  expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('項目を修正');
  rerender(<WorkflowGuide step={4} />);
  expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('JSONを出力');
  expect(screen.getByText(/修正を保存しました/)).toBeVisible();
});

function SessionProbe() {
  const { file, sample, autoAnalyze } = useDrawingSession();
  return (
    <p data-testid="session">
      {JSON.stringify({ name: file?.name ?? null, type: file?.type ?? null, sample, autoAnalyze })}
    </p>
  );
}
function mockSample(bytes: number[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/provider') {
        return Response.json({ provider: 'test' });
      }
      if (url === '/samples/fictional-floor-plan-sample.png') {
        return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'image/png' } });
      }
      throw new Error(`unexpected request ${url}`);
    }),
  );
}
const pngBytes = [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0, 0, 0, 0, 0];

it('loads the bundled sample and starts analysis by itself in fixed sample mode', async () => {
  mockSample(pngBytes);
  render(
    <ProviderStatusProvider initial="test">
      <DrawingSession>
        <SampleTrialButton />
        <SessionProbe />
      </DrawingSession>
    </ProviderStatusProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: /サンプル図面で試す/ }));
  await waitFor(() => expect(push).toHaveBeenCalledWith('/analyze'));
  expect(JSON.parse(screen.getByTestId('session').textContent!)).toEqual({
    name: 'fictional-floor-plan-sample.png',
    type: 'image/png',
    sample: true,
    autoAnalyze: true,
  });
});

it('never starts a real API call by itself', async () => {
  mockSample(pngBytes);
  render(
    <ProviderStatusProvider initial="openai">
      <DrawingSession>
        <SampleTrialButton />
        <SessionProbe />
      </DrawingSession>
    </ProviderStatusProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: /サンプル図面を開く/ }));
  await waitFor(() => expect(push).toHaveBeenCalledWith('/analyze'));
  expect(JSON.parse(screen.getByTestId('session').textContent!)).toMatchObject({
    sample: true,
    autoAnalyze: false,
  });
});

it('reports a sample that cannot be read instead of opening an empty workspace', async () => {
  mockSample([1, 2, 3]);
  render(
    <ProviderStatusProvider initial="test">
      <DrawingSession>
        <SampleTrialButton />
        <SessionProbe />
      </DrawingSession>
    </ProviderStatusProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: /サンプル図面で試す/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent('サンプル図面を読み込めませんでした');
  expect(push).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: /サンプル図面で試す/ })).toBeEnabled();
});
