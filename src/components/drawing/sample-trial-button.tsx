'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { useProviderState } from '@/components/provider/provider-status';
import { matchesSignature } from '@/lib/file/validation';

import { useDrawingSession } from './drawing-session';

/** A fictional floor plan drawn for this demo (see public/samples/fictional-floor-plan-sample.svg). */
export const SAMPLE_DRAWING = {
  url: '/samples/fictional-floor-plan-sample.png',
  name: 'fictional-floor-plan-sample.png',
  type: 'image/png',
} as const;

export function SampleTrialButton() {
  const { setFile } = useDrawingSession();
  const provider = useProviderState();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Only the fixed sample may start by itself; a real API call must be started by the user.
  const autoAnalyze = provider === 'test';
  async function start() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(SAMPLE_DRAWING.url);
      if (!response.ok) {
        throw new Error('sample not found');
      }
      const file = new File([await response.blob()], SAMPLE_DRAWING.name, {
        type: SAMPLE_DRAWING.type,
      });
      if (!matchesSignature(new Uint8Array(await file.slice(0, 16).arrayBuffer()), file.type)) {
        throw new Error('sample is not a PNG');
      }
      setFile(file, { sample: true, autoAnalyze });
      router.push('/analyze');
    } catch {
      setError(
        'サンプル図面を読み込めませんでした。ページを再読み込みして、もう一度お試しください。',
      );
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="primary sample-button"
        disabled={busy || provider === 'loading'}
        onClick={() => void start()}
      >
        <span>
          {busy ? '読み込み中…' : autoAnalyze ? 'サンプル図面で試す' : 'サンプル図面を開く'}
        </span>
        <small>
          {autoAnalyze
            ? '読み込みから解析まで自動で進みます（APIキー不要）'
            : '読み込み後、次の画面で「解析開始」を押して解析します'}
        </small>
      </button>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </>
  );
}
