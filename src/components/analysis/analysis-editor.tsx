'use client';
import { useState } from 'react';

import type { DrawingElement } from '@/features/drawing-analysis/domain/drawing-analysis';
import {
  DrawingElementSchema,
  elementTypes,
} from '@/features/drawing-analysis/domain/drawing-analysis.schema';

export function AnalysisEditor({
  element,
  onSave,
}: {
  element: DrawingElement;
  onSave: (value: DrawingElement) => void;
}) {
  const [draft, setDraft] = useState(element);
  const [message, setMessage] = useState('');
  const textFields = ['label', 'notes'] as const;
  return (
    <form
      className="editor"
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = DrawingElementSchema.safeParse(draft);
        if (parsed.success) {
          onSave(parsed.data);
          setMessage(
            '変更を保存しました（この画面内のみ）。ファイルとして残すには、右上の「JSON Export」で出力してください。',
          );
        } else {
          setMessage('数値は 0 以上の有効な値にしてください。');
        }
      }}
    >
      <h3>抽出内容を修正</h3>
      <p className="fine-print">
        図面と見比べて、誤りがあれば値を直して「変更を保存」を押してください。空欄にした項目は未取得（null）として保存されます。
      </p>
      <label>
        type
        <select
          value={draft.type}
          onChange={(e) => setDraft({ ...draft, type: e.target.value as DrawingElement['type'] })}
        >
          {elementTypes.map((type) => (
            <option key={type}>{type}</option>
          ))}
        </select>
      </label>
      <label>
        rawText（OCR原文）
        <textarea readOnly value={element.rawText ?? ''} rows={3} />
      </label>
      <p className="fine-print">
        OCR原文は変更せず保存します。修正は各抽出項目に反映してください。
      </p>
      {textFields.map((field) => (
        <label key={field}>
          {field}
          <input
            value={draft[field] ?? ''}
            onChange={(e) => setDraft({ ...draft, [field]: e.target.value || null })}
          />
        </label>
      ))}
      {(
        [
          'material',
          'roomName',
          'roomNumber',
          'areaSqm',
          'normalizedText',
          'thicknessMm',
          'dimensionMm',
        ] as const
      ).map((field) => (
        <label key={field}>
          {field}
          <input
            type={field.endsWith('Mm') || field === 'areaSqm' ? 'number' : 'text'}
            min={field.endsWith('Mm') || field === 'areaSqm' ? 0 : undefined}
            step={field.endsWith('Mm') || field === 'areaSqm' ? 'any' : undefined}
            value={draft.properties[field] ?? ''}
            onChange={(e) =>
              setDraft({
                ...draft,
                properties: {
                  ...draft.properties,
                  [field]:
                    e.target.value === ''
                      ? null
                      : field.endsWith('Mm') || field === 'areaSqm'
                        ? Number(e.target.value)
                        : e.target.value,
                },
              })
            }
          />
        </label>
      ))}
      <button className="primary" type="submit">
        変更を保存
      </button>
      <p role="status" className="fine-print">
        {message}
      </p>
    </form>
  );
}
