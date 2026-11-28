'use client';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { useProviderState } from '@/components/provider/provider-status';
import { matchesSignature, validateFile } from '@/lib/file/validation';

import { useDrawingSession } from './drawing-session';
import { SAMPLE_DRAWING, SampleTrialButton } from './sample-trial-button';

export function DrawingUploader() {
  const { setFile } = useDrawingSession();
  const provider = useProviderState();
  const router = useRouter();
  const [candidate, setCandidate] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const sequence = useRef(0);
  async function choose(file?: File) {
    const token = ++sequence.current;
    setCandidate(null);
    setError('');
    if (!file) {
      return;
    }
    setBusy(true);
    try {
      const invalid = validateFile(file);
      if (invalid) {
        throw new Error(invalid);
      }
      if (!matchesSignature(new Uint8Array(await file.slice(0, 16).arrayBuffer()), file.type)) {
        throw new Error('ファイルの内容と形式が一致しません。');
      }
      if (token === sequence.current) {
        setCandidate(file);
      }
    } catch (e) {
      if (token === sequence.current) {
        setError(e instanceof Error ? e.message : 'ファイルを読み込めませんでした。');
      }
    } finally {
      if (token === sequence.current) {
        setBusy(false);
      }
    }
  }
  return (
    <section className="upload-card">
      <div className="sample-card">
        <Image
          src={SAMPLE_DRAWING.url}
          alt="サンプル図面のプレビュー（架空の平面図）"
          width={1200}
          height={800}
          unoptimized
        />
        <div>
          <h2>まずはサンプルで試す</h2>
          <p>
            同梱の架空の平面図（実在の建物ではありません）で、解析 → 候補の確認 → 修正 → JSON出力
            を一通り体験できます。
          </p>
          <SampleTrialButton />
        </div>
      </div>
      <p className="divider">
        <span>または、自分の図面を使う</span>
      </p>
      <div
        className={`drop-zone ${drag ? 'dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          void choose(e.dataTransfer.files[0]);
        }}
      >
        <span className="upload-icon">↥</span>
        <h2>図面をドラッグ＆ドロップ</h2>
        <p>またはファイルを選択してください</p>
        <label className="button secondary">
          ファイルを選択
          <input
            aria-label="図面ファイル"
            type="file"
            accept="application/pdf,image/png,image/jpeg"
            onChange={(e) => void choose(e.target.files?.[0])}
          />
        </label>
        <small>PDF / PNG / JPEG · 最大 20 MB · PDFは表示中の1ページずつ解析</small>
      </div>
      {candidate && (
        <p className="file-name">
          ✓ {candidate.name} <small>({(candidate.size / 1024 / 1024).toFixed(2)} MB)</small>
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button
        className="primary continue"
        disabled={!candidate || busy}
        onClick={() => {
          if (candidate) {
            setFile(candidate);
            router.push('/analyze');
          }
        }}
      >
        {busy ? '確認中…' : '解析画面へ →'}
      </button>
      <p className="fine-print">
        {provider === 'test'
          ? '固定サンプルモードのため、選んだ図面の内容は解析されず、どの図面でも同じ固定結果（W-01）が表示されます。図面は外部に送信されません。'
          : 'OpenAI 設定時、解析したページが外部 AI に送信されます。送信可能な図面を使用してください。'}
      </p>
    </section>
  );
}
