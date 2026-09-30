import { fireEvent, render, screen } from '@testing-library/react';
import { type ComponentProps, useState } from 'react';
import { expect, it, vi } from 'vitest';

import { AnalysisPanel as ControlledAnalysisPanel } from '@/components/analysis/analysis-panel';
import { DEFAULT_ELEMENT_FILTERS, filterElements } from '@/components/analysis/element-filters';
import { BoundingBoxLayer } from '@/components/drawing/bounding-box-layer';
import { TestDrawingAnalyzer } from '@/features/drawing-analysis/infrastructure/ai/test-drawing-analyzer';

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

it('selects elements from the list and the overlay', async () => {
  const analysis = await new TestDrawingAnalyzer().analyze({
    imageBase64: '',
    mimeType: 'image/png',
    pageNumber: 1,
  });
  const select = vi.fn();
  render(
    <>
      <AnalysisPanel analysis={analysis} selected={null} onSelect={select} onSave={vi.fn()} />
      <BoundingBoxLayer elements={analysis.elements} selected={null} onSelect={select} />
    </>,
  );
  fireEvent.click(screen.getByRole('button', { name: /AI confidence/ }));
  fireEvent.click(screen.getByRole('button', { name: '図面の W-01' }));
  expect(select).toHaveBeenNthCalledWith(1, 'test-wall-01');
  expect(select).toHaveBeenNthCalledWith(2, 'test-wall-01');
});
it('saves edited text, nulls and numeric properties', async () => {
  const analysis = await new TestDrawingAnalyzer().analyze({
    imageBase64: '',
    mimeType: 'image/png',
    pageNumber: 1,
  });
  const save = vi.fn();
  render(
    <AnalysisPanel analysis={analysis} selected="test-wall-01" onSelect={vi.fn()} onSave={save} />,
  );
  fireEvent.change(screen.getByLabelText('label'), { target: { value: 'W-02' } });
  fireEvent.change(screen.getByLabelText('thicknessMm'), { target: { value: '15' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'material' }), {
    target: { value: '' },
  });
  fireEvent.click(screen.getByRole('button', { name: '変更を保存' }));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      label: 'W-02',
      rawText: 'W-01 GB-R 12.5',
      properties: expect.objectContaining({ thicknessMm: 15, material: null }),
    }),
  );
});
it('exports current analysis as JSON', async () => {
  const analysis = await new TestDrawingAnalyzer().analyze({
    imageBase64: '',
    mimeType: 'image/png',
    pageNumber: 2,
  });
  const create = vi.fn(() => 'blob:test');
  URL.createObjectURL = create;
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  render(<AnalysisPanel analysis={analysis} selected={null} onSelect={vi.fn()} onSave={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'JSON Export' }));
  expect(create).toHaveBeenCalledWith(expect.any(Blob));
  expect(click).toHaveBeenCalledOnce();
  click.mockRestore();
});

it('shows room properties and self-reported confidence while preserving original OCR while editing extracted properties', async () => {
  const analysis = await new TestDrawingAnalyzer().analyze({
    imageBase64: '',
    mimeType: 'image/png',
    pageNumber: 1,
  });
  analysis.elements[0] = {
    ...analysis.elements[0],
    type: 'room',
    rawText: '会 議 室\n002\n12.5㎡',
    properties: {
      ...analysis.elements[0].properties,
      roomName: '会議室',
      roomNumber: '002',
      areaSqm: 12.5,
      normalizedText: '会議室 002 12.5 m²',
    },
  };
  const save = vi.fn();
  render(
    <AnalysisPanel analysis={analysis} selected="test-wall-01" onSelect={vi.fn()} onSave={save} />,
  );
  expect(screen.getByText(/AI confidence（自己申告）/)).toBeVisible();
  expect(screen.getByLabelText('roomNumber')).toHaveValue('002');
  expect(screen.getByLabelText('areaSqm')).toHaveValue(12.5);
  expect(screen.getByLabelText('rawText（OCR原文）')).toHaveAttribute('readonly');
  fireEvent.change(screen.getByLabelText('normalizedText'), { target: { value: '会議室 002' } });
  fireEvent.click(screen.getByRole('button', { name: '変更を保存' }));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      rawText: '会 議 室\n002\n12.5㎡',
      properties: expect.objectContaining({ normalizedText: '会議室 002' }),
    }),
  );
});

it('counts review candidates once, filters them, and selects their drawing location', async () => {
  const analysis = await new TestDrawingAnalyzer().analyze({
    imageBase64: '',
    mimeType: 'image/png',
    pageNumber: 1,
  });
  analysis.elements.push({
    ...analysis.elements[0],
    id: 'unknown-1',
    type: 'unknown',
    label: '不明な記号',
    rawText: '?',
    confidence: null,
  });
  const select = vi.fn();
  render(<AnalysisPanel analysis={analysis} selected={null} onSelect={select} onSave={vi.fn()} />);
  expect(screen.getByText('検出 2件 ／ 要確認 1件')).toBeVisible();
  expect(screen.getByText(/未検出数・検出率は正解データがない/)).toBeVisible();
  fireEvent.click(screen.getByLabelText('要確認のみ表示'));
  expect(screen.queryByRole('button', { name: /W-01/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /不明な記号/ }));
  expect(select).toHaveBeenCalledWith('unknown-1');
  fireEvent.click(screen.getByLabelText('要確認のみ表示'));
  expect(screen.getByRole('button', { name: /W-01/ })).toBeVisible();
});
it('shows failure details and location even when no analysis result exists', () => {
  const region = {
    id: 'overview',
    label: 'ページ全体',
    status: 'failed' as const,
    error: 'AI timeout',
    elementCount: null,
    view: { kind: 'overview' as const, bounds: { x: 0, y: 0, width: 1, height: 1 } },
  };
  const select = vi.fn();
  render(
    <AnalysisPanel
      analysis={null}
      selected={null}
      onSelect={vi.fn()}
      onSave={vi.fn()}
      progress={{ completed: 1, total: 1, regions: [region] }}
      onRegionSelect={select}
    />,
  );
  expect(screen.getByText('AI timeout')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'ページ全体の位置' }));
  expect(select).toHaveBeenCalledWith(region);
  fireEvent.click(screen.getByRole('button', { name: '領域の強調を解除' }));
  expect(select).toHaveBeenLastCalledWith(null);
});

it('combines confidence and type controls and resets to all results', async () => {
  const analysis = await new TestDrawingAnalyzer().analyze({
    imageBase64: '',
    mimeType: 'image/png',
    pageNumber: 1,
  });
  analysis.elements.push({
    ...analysis.elements[0],
    id: 'door-null',
    type: 'door',
    label: 'D01',
    rawText: 'D01',
    confidence: null,
  });
  render(<AnalysisPanel analysis={analysis} selected={null} onSelect={vi.fn()} onSave={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('confidenceで絞り込み'), { target: { value: '0.7' } });
  expect(screen.getByText('表示 1 / 全2件')).toBeVisible();
  expect(screen.getByLabelText('confidence不明（null）も表示')).toBeChecked();
  fireEvent.click(screen.getByLabelText('confidence不明（null）も表示'));
  expect(screen.getByText('表示 0 / 全2件')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'フィルターをリセット' }));
  expect(screen.getByText('表示 2 / 全2件')).toBeVisible();
  fireEvent.click(screen.getByText('type別表示（複数選択）'));
  fireEvent.click(screen.getByLabelText('door', { exact: true }));
  expect(screen.getByText('表示 1 / 全2件')).toBeVisible();
  expect(screen.queryByRole('button', { name: /D01.*AI confidence/ })).not.toBeInTheDocument();
});
