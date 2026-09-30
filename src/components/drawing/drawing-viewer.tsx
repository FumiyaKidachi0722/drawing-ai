'use client';
import { useEffect, useState } from 'react';

import type { DrawingElement } from '@/features/drawing-analysis/domain/drawing-analysis';

import { BoundingBoxLayer } from './bounding-box-layer';

export function DrawingViewer({
  blob,
  elements,
  selected,
  onSelect,
}: {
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
            <BoundingBoxLayer elements={elements} selected={selected} onSelect={onSelect} />
          </>
        )}
      </div>
    </div>
  );
}
