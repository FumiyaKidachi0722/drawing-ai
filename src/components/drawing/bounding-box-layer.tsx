'use client';
import {
  bboxStyle,
  type DrawingElement,
} from '@/features/drawing-analysis/domain/drawing-analysis';

export function BoundingBoxLayer({
  elements,
  selected,
  onSelect,
}: {
  elements: DrawingElement[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="bbox-layer">
      {elements.map((el) => (
        <button
          key={el.id}
          data-testid={`bbox-${el.id}`}
          aria-label={`図面の ${el.label || el.type}`}
          aria-pressed={selected === el.id}
          className={`bbox ${selected === el.id ? 'selected' : ''}`}
          style={bboxStyle(el.bbox)}
          onClick={() => onSelect(el.id)}
        >
          <span>
            {el.type} · {el.label}
          </span>
        </button>
      ))}
    </div>
  );
}
