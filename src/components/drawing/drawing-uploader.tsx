'use client';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { matchesSignature, validateFile } from '@/lib/file/validation';

import { useDrawingSession } from './drawing-session';

export function DrawingUploader() {
  const { setFile } = useDrawingSession();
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
        <small>PDF / PNG / JPEG · 最大 20 MB</small>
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
        OpenAI 設定時、解析したページが外部 AI に送信されます。送信可能な図面を使用してください。
      </p>
    </section>
  );
}
