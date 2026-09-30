import { reviewReasons } from '@/features/drawing-analysis/domain/analysis-review';
import type {
  DrawingElement,
  DrawingElementType,
} from '@/features/drawing-analysis/domain/drawing-analysis';
import { elementTypes } from '@/features/drawing-analysis/domain/drawing-analysis.schema';

export type ElementFilters = {
  reviewOnly: boolean;
  types: DrawingElementType[];
  confidenceBelow: number | null;
  includeUnknownConfidence: boolean;
};
export const DEFAULT_ELEMENT_FILTERS: ElementFilters = {
  reviewOnly: false,
  types: [...elementTypes],
  confidenceBelow: null,
  includeUnknownConfidence: true,
};
export function filterElements(elements: DrawingElement[], filters: ElementFilters) {
  return elements.filter(
    (element) =>
      filters.types.includes(element.type) &&
      (!filters.reviewOnly || reviewReasons(element).length > 0) &&
      (filters.confidenceBelow === null ||
        (element.confidence === null
          ? filters.includeUnknownConfidence
          : element.confidence < filters.confidenceBelow)),
  );
}
export function ElementFilterControls({
  filters,
  onChange,
  visibleCount,
  total,
}: {
  filters: ElementFilters;
  onChange: (filters: ElementFilters) => void;
  visibleCount: number;
  total: number;
}) {
  return (
    <section className="element-filters" aria-label="表示フィルター">
      <label className="review-filter">
        <input
          type="checkbox"
          checked={filters.reviewOnly}
          onChange={(event) => onChange({ ...filters, reviewOnly: event.target.checked })}
        />{' '}
        要確認のみ表示
      </label>
      <details>
        <summary>type別表示（複数選択）</summary>
        <div className="filter-actions">
          <button
            className="secondary"
            onClick={() => onChange({ ...filters, types: [...elementTypes] })}
          >
            全typeを選択
          </button>
          <button className="secondary" onClick={() => onChange({ ...filters, types: [] })}>
            全typeを解除
          </button>
        </div>
        <div className="type-filters">
          {elementTypes.map((type) => (
            <label key={type}>
              <input
                type="checkbox"
                checked={filters.types.includes(type)}
                onChange={(event) =>
                  onChange({
                    ...filters,
                    types: event.target.checked
                      ? [...filters.types, type]
                      : filters.types.filter((value) => value !== type),
                  })
                }
              />{' '}
              {type}
            </label>
          ))}
        </div>
      </details>
      <label className="confidence-filter">
        confidenceで絞り込み
        <select
          value={filters.confidenceBelow ?? 'all'}
          onChange={(event) =>
            onChange({
              ...filters,
              confidenceBelow: event.target.value === 'all' ? null : Number(event.target.value),
            })
          }
        >
          <option value="all">全件（不明を含む）</option>
          {[0.3, 0.5, 0.7, 0.9, 1].map((threshold) => (
            <option key={threshold} value={threshold}>
              {threshold}未満
            </option>
          ))}
        </select>
      </label>
      {filters.confidenceBelow !== null && (
        <label>
          <input
            type="checkbox"
            checked={filters.includeUnknownConfidence}
            onChange={(event) =>
              onChange({ ...filters, includeUnknownConfidence: event.target.checked })
            }
          />{' '}
          confidence不明（null）も表示
        </label>
      )}
      <p className="fine-print">
        各条件をすべて満たす要素を一覧と図面に表示します。confidenceはAIの自己申告値です。
      </p>
      <p role="status">
        表示 {visibleCount} / 全{total}件
      </p>
      <button className="secondary" onClick={() => onChange(DEFAULT_ELEMENT_FILTERS)}>
        フィルターをリセット
      </button>
      <p className="fine-print">集計とJSON Exportはフィルターに関係なく全件が対象です。</p>
    </section>
  );
}
