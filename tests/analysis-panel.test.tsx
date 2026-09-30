import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { AnalysisPanel } from '@/components/analysis/analysis-panel';
import { BoundingBoxLayer } from '@/components/drawing/bounding-box-layer';
import { TestDrawingAnalyzer } from '@/features/drawing-analysis/infrastructure/ai/test-drawing-analyzer';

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
  fireEvent.change(screen.getByLabelText('material'), { target: { value: '' } });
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
