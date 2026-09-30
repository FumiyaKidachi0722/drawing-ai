'use client';
import { useEffect, useRef } from 'react';

import type {
  AnalysisProgress,
  AnalysisRegion,
} from '@/features/drawing-analysis/application/analyze-page';
import { reviewReasons } from '@/features/drawing-analysis/domain/analysis-review';
import {
  type DrawingAnalysis,
  type DrawingElement,
  serializeAnalysis,
} from '@/features/drawing-analysis/domain/drawing-analysis';

import { AnalysisDetails } from './analysis-details';
import { AnalysisEditor } from './analysis-editor';
import { ElementFilterControls, type ElementFilters } from './element-filters';

export function AnalysisPanel({
  analysis,
  selected,
  onSelect,
  onSave,
  progress,
  onRegionSelect,
  filters,
  onFiltersChange,
  visibleElements,
}: {
  filters: ElementFilters;
  onFiltersChange: (filters: ElementFilters) => void;
  visibleElements: DrawingElement[];
  progress?: AnalysisProgress;
  onRegionSelect?: (region: AnalysisRegion | null) => void;
  analysis: DrawingAnalysis | null;
  selected: string | null;
  onSelect: (id: string) => void;
  onSave: (element: DrawingElement) => void;
}) {
  const panel = useRef<HTMLElement>(null);
  const element = visibleElements.find((el) => el.id === selected);
  useEffect(() => {
    panel.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selected]);
  function download() {
    if (!analysis) {
      return;
    }
    const url = URL.createObjectURL(
      new Blob([serializeAnalysis(analysis)], { type: 'application/json' }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `drawing-page-${analysis.pageNumber}.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <aside className="analysis-panel" ref={panel}>
      <div className="panel-heading">
        <h2>
          解析結果 <span>{analysis?.elements.length ?? '—'}</span>
        </h2>
        <button className="secondary" disabled={!analysis} onClick={download}>
          JSON Export
        </button>
      </div>
      <p className="notice">AI の結果は確認候補です。必ず人の目で確認してください。</p>
      <AnalysisDetails analysis={analysis} progress={progress} onRegionSelect={onRegionSelect} />
      {!analysis ? (
        <div className="empty-state">
          <span>⌕</span>
          <h3>図面の情報を読み取る</h3>
          <p>
            「解析開始」を押すと、
            <br />
            ここに抽出結果が表示されます。
          </p>
        </div>
      ) : (
        <>
          <p className="summary">{analysis.summary}</p>
          {analysis.warnings.map((warning, index) => (
            <p className="warning" key={index}>
              {warning}
            </p>
          ))}
          {analysis.elements.length === 0 && <p>抽出要素はありません。</p>}
          <ElementFilterControls
            filters={filters}
            onChange={onFiltersChange}
            visibleCount={visibleElements.length}
            total={analysis.elements.length}
          />
          {visibleElements.length === 0 && analysis.elements.length > 0 && (
            <p>条件に一致する要素はありません。フィルターを変更してください。</p>
          )}
          <div className="result-list">
            {visibleElements.map((el) => (
              <button
                key={el.id}
                className={`analysis-item ${selected === el.id ? 'selected' : ''}`}
                aria-pressed={selected === el.id}
                onClick={() => onSelect(el.id)}
              >
                <div>
                  <span className="type-label">{el.type}</span>
                  <strong>{el.label || '名称不明'}</strong>
                </div>
                <p style={{ whiteSpace: 'pre-wrap' }}>{el.rawText || '読み取りテキストなし'}</p>
                {el.properties.normalizedText !== null && (
                  <p>正規化: {el.properties.normalizedText}</p>
                )}
                {el.type === 'room' && (
                  <p>
                    室名: {el.properties.roomName ?? '不明'} / 室番号:{' '}
                    {el.properties.roomNumber ?? '不明'} / 面積:{' '}
                    {el.properties.areaSqm === null ? '不明' : `${el.properties.areaSqm} m²`}
                  </p>
                )}
                {reviewReasons(el).length > 0 && (
                  <p className="uncertain">要確認: {reviewReasons(el).join(' ／ ')}</p>
                )}
                <small className={el.confidence === null || el.confidence < 0.7 ? 'uncertain' : ''}>
                  AI confidence（自己申告）:{' '}
                  {el.confidence === null ? '不明' : el.confidence.toFixed(2)}
                  {el.confidence === null || el.confidence < 0.7 ? ' · 要確認' : ''}
                </small>
              </button>
            ))}
          </div>
          <p className="fine-print">
            AI confidence はモデルの自己申告値で、正確性の保証ではありません。
          </p>
          {element && (
            <details className="element-details" key={`details-${element.id}`}>
              <summary>選択した要素の詳細</summary>
              <dl>
                <dt>ID</dt>
                <dd>{element.id}</dd>
                <dt>位置（ページ全体に対する0〜1の座標）</dt>
                <dd>{JSON.stringify(element.bbox)}</dd>
                {Object.entries(element.properties).map(([name, value]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{value ?? '未取得'}</dd>
                  </div>
                ))}
                <dt>AIの補足</dt>
                <dd>{element.notes ?? 'なし'}</dd>
              </dl>
            </details>
          )}
          {element && (
            <AnalysisEditor
              key={`${analysis.pageNumber}-${element.id}`}
              element={element}
              onSave={onSave}
            />
          )}
        </>
      )}
    </aside>
  );
}
