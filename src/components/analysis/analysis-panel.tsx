'use client';
import { useEffect, useRef } from 'react';

import { providerCopy, type ProviderState } from '@/components/provider/provider-status';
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
  provider = 'loading',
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
  /** Which analyzer produced `analysis`; shown so a fixed sample is never mistaken for real AI. */
  provider?: ProviderState;
  selected: string | null;
  onSelect: (id: string) => void;
  onSave: (element: DrawingElement) => void;
}) {
  const panel = useRef<HTMLElement>(null);
  const element = visibleElements.find((el) => el.id === selected);
  useEffect(() => {
    // Reveal the selected item together with its inline editor.
    panel.current
      ?.querySelector('.result-entry:has([aria-pressed="true"])')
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
        <button
          className="secondary"
          disabled={!analysis}
          onClick={download}
          title={
            analysis
              ? '表示中のページの修正済み結果をJSONファイルで保存します'
              : '解析が終わると使えます'
          }
        >
          JSON Export
        </button>
      </div>
      {analysis && providerCopy[provider].result && (
        <p className="result-source" data-provider={provider} data-testid="result-source">
          {providerCopy[provider].result}
        </p>
      )}
      <p className="notice">
        {provider === 'test'
          ? '固定サンプルの結果は、確認・修正の操作を試すための例です。実際の図面では、必ず人の目で確認してください。'
          : 'AI の結果は確認候補です。必ず人の目で確認してください。'}
      </p>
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
          {provider === 'test' && (
            <p>固定サンプルモードのため、結果は決まった1件（壁記号 W-01）になります。</p>
          )}
        </div>
      ) : (
        <>
          <p className="summary">{analysis.summary}</p>
          {analysis.warnings.map((warning, index) => (
            <p className="warning" key={index}>
              {warning}
            </p>
          ))}
          {analysis.elements.length === 0 && (
            <p>
              抽出要素はありません。再解析をお試しください。このMVPでは検出枠の追加・削除はできません。
            </p>
          )}
          <ElementFilterControls
            filters={filters}
            onChange={onFiltersChange}
            visibleCount={visibleElements.length}
            total={analysis.elements.length}
          />
          {visibleElements.length === 0 && analysis.elements.length > 0 && (
            <p>条件に一致する要素はありません。フィルターを変更してください。</p>
          )}
          {!element && visibleElements.length > 0 && (
            <p className="hint">
              候補をクリックすると（図面上の枠でも選べます）、その場で内容を修正できます。
            </p>
          )}
          <div className="result-list">
            {visibleElements.map((el) => (
              <div key={el.id} className="result-entry">
                <button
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
                  <small
                    className={el.confidence === null || el.confidence < 0.7 ? 'uncertain' : ''}
                  >
                    AI confidence（自己申告）:{' '}
                    {el.confidence === null ? '不明' : el.confidence.toFixed(2)}
                    {el.confidence === null || el.confidence < 0.7 ? ' · 要確認' : ''}
                  </small>
                </button>
                {element?.id === el.id && (
                  <div className="entry-editor">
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
                    <AnalysisEditor
                      key={`${analysis.pageNumber}-${element.id}`}
                      element={element}
                      onSave={onSave}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
          <p className="fine-print">
            AI confidence はモデルの自己申告値で、正確性の保証ではありません。
          </p>
        </>
      )}
    </aside>
  );
}
