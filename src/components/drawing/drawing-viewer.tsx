'use client';
import { useEffect, useState } from 'react';

import type { AnalysisRegion } from '@/features/drawing-analysis/application/analyze-page';
import {
  bboxStyle,
  type DrawingElement,
} from '@/features/drawing-analysis/domain/drawing-analysis';

import { BoundingBoxLayer } from './bounding-box-layer';

export function DrawingViewer({
  blob,
  elements,
  selected,
  onSelect,
  region,
}: {
  region?: AnalysisRegion | null;
  blob: Blob;
  elements: DrawingElement[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return (
    <div className="drawing-scroll">
      <div className="drawing-sheet">
        {url && (
          <>
            {/* The exact locally rendered blob is also the AI input; next/image cannot optimize blob URLs. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="解析対象の図面" />
            {region && (
              <div
                className="analysis-region"
                style={bboxStyle(region.view.bounds)}
                role="img"
                aria-label={`${region.label}の範囲`}
              >
                <span>{region.label}</span>
              </div>
            )}
            <BoundingBoxLayer elements={elements} selected={selected} onSelect={onSelect} />
          </>
        )}
      </div>
    </div>
  );
}
