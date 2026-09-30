'use client';
import Link from 'next/link';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useEffect, useRef, useState } from 'react';

import { AnalysisPanel } from '@/components/analysis/analysis-panel';
import {
  DEFAULT_ELEMENT_FILTERS,
  type ElementFilters,
  filterElements,
} from '@/components/analysis/element-filters';
import { useDrawingSession } from '@/components/drawing/drawing-session';
import { DrawingViewer } from '@/components/drawing/drawing-viewer';
import type {
  AnalysisProgress,
  AnalysisRegion,
} from '@/features/drawing-analysis/application/analyze-page';
import type { DrawingAnalysis } from '@/features/drawing-analysis/domain/drawing-analysis';
import { analyzePageImage } from '@/lib/image/analyze-page-image';
import { loadPdf, prepareImage, renderPageToImage } from '@/lib/pdf/render-page-to-image';

export default function AnalyzePage() {
  const { file } = useDrawingSession();
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(1);
  const [image, setImage] = useState<{ blob: Blob; page: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [results, setResults] = useState<Record<number, DrawingAnalysis>>({});
  const [filters, setFilters] = useState<ElementFilters>(DEFAULT_ELEMENT_FILTERS);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);
  const [reports, setReports] = useState<Record<number, AnalysisProgress>>({});
  const [region, setRegion] = useState<AnalysisRegion | null>(null);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const requestRef = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!file) {
      return;
    }
    let disposed = false;
    let document: PDFDocumentProxy | undefined;
    setLoading(true);
    setError('');
    async function load() {
      try {
        if (file!.type === 'application/pdf') {
          document = await loadPdf(file!);
          if (disposed) {
            await document.destroy();
            return;
          }
          setPdf(document);
          setTotal(document.numPages);
        } else {
          const blob = await prepareImage(file!);
          if (!disposed) {
            setImage({ blob, page: 1 });
            setLoading(false);
          }
        }
      } catch (e) {
        if (!disposed) {
          setError(e instanceof Error ? e.message : '図面を読み込めませんでした。');
          setLoading(false);
        }
      }
    }
    void load();
    return () => {
      disposed = true;
      void document?.destroy();
      requestRef.current?.abort();
    };
  }, [file]);
  useEffect(() => {
    if (!pdf) {
      return;
    }
    let disposed = false;
    setLoading(true);
    setImage(null);
    setError('');
    renderPageToImage(pdf, page)
      .then((blob) => {
        if (!disposed) {
          setImage({ blob, page });
        }
      })
      .catch(() => {
        if (!disposed) {
          setError('PDF ページを描画できませんでした。');
        }
      })
      .finally(() => {
        if (!disposed) {
          setLoading(false);
        }
      });
    return () => {
      disposed = true;
    };
  }, [pdf, page]);
  async function analyze() {
    if (!image || image.page !== page || lock.current) {
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    const controller = new AbortController();
    requestRef.current = controller;
    setProgress(null);
    setRegion(null);
    setReports((previous) => {
      const next = { ...previous };
      delete next[page];
      return next;
    });
    try {
      const parsed = await analyzePageImage(image.blob, page, controller.signal, (update) => {
        setProgress(update);
        setReports((previous) => ({ ...previous, [page]: update }));
      });
      controller.signal.throwIfAborted();
      setResults((previous) => ({ ...previous, [page]: parsed }));
      setSelected(null);
    } catch (e) {
      setError(
        controller.signal.aborted
          ? '解析を中断しました。時間をおいて再度お試しください。'
          : e instanceof Error
            ? e.message
            : '解析に失敗しました。',
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (!file) {
    return (
      <main className="upload-page">
        <h1>図面を選択してください</h1>
        <p>再読み込みすると、ファイルと解析結果はクリアされます。</p>
        <Link className="button primary" href="/">
          アップロードへ戻る
        </Link>
      </main>
    );
  }
  const analysis = results[page] || null;
  const visibleElements = filterElements(analysis?.elements ?? [], filters);
  const visibleSelected = visibleElements.some((element) => element.id === selected)
    ? selected
    : null;
  return (
    <main className="workspace">
      <div className="workspace-toolbar">
        <div>
          <p className="eyebrow">REVIEW WORKSPACE</p>
          <h1>{file.name}</h1>
        </div>
        <div className="toolbar-actions">
          <Link href="/" className="button secondary">
            別の図面
          </Link>
          <button
            className="primary"
            disabled={loading || busy || !image || image.page !== page}
            onClick={() => void analyze()}
          >
            {busy ? '解析中…' : analysis ? '再解析' : '解析開始'}
          </button>
          {busy && (
            <button className="secondary" onClick={() => requestRef.current?.abort()}>
              中止
            </button>
          )}
        </div>
      </div>
      <p className="fine-print">
        表示中のページを全体と拡大領域に分けて解析します。領域数に応じて時間とAPI利用料が増えます。
      </p>
      {busy && (
        <p role="status">
          {progress
            ? `解析中… ${progress.completed} / ${progress.total} 領域完了。1領域に数分かかる場合があります（最大10分）。この画面でお待ちください。中止ボタンで停止できます。`
            : '解析画像を準備中…'}
        </p>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="workspace-grid">
        <section className="viewer-panel">
          <div className="viewer-heading">
            <span>DRAWING / {String(page).padStart(2, '0')}</span>
            <span>枠に触れるとラベル表示 · クリックで選択</span>
          </div>
          {loading ? (
            <div className="viewer-loading" role="status">
              図面を読み込み中…
            </div>
          ) : image && image.page === page ? (
            <DrawingViewer
              blob={image.blob}
              elements={visibleElements}
              selected={visibleSelected}
              region={region}
              onSelect={(id) => {
                setRegion(null);
                setSelected(id);
              }}
            />
          ) : (
            <div className="viewer-loading">プレビューを表示できません。</div>
          )}
          <div className="page-controls">
            <button
              className="secondary"
              disabled={page === 1 || busy || loading}
              onClick={() => {
                setPage(page - 1);
                setSelected(null);
                setRegion(null);
              }}
            >
              前へ
            </button>
            <span>
              Page {page} / {total}
            </span>
            <button
              className="secondary"
              disabled={page === total || busy || loading}
              onClick={() => {
                setPage(page + 1);
                setSelected(null);
                setRegion(null);
              }}
            >
              次へ
            </button>
          </div>
        </section>
        <AnalysisPanel
          key={page}
          analysis={analysis}
          filters={filters}
          visibleElements={visibleElements}
          onFiltersChange={(next) => {
            setFilters(next);
            setRegion(null);
            if (
              !filterElements(analysis?.elements ?? [], next).some(
                (element) => element.id === selected,
              )
            ) {
              setSelected(null);
            }
          }}
          progress={reports[page]}
          onRegionSelect={(value) => {
            setRegion(value);
            setSelected(null);
          }}
          selected={visibleSelected}
          onSelect={(id) => {
            setRegion(null);
            setSelected(id);
          }}
          onSave={(element) => {
            if (filterElements([element], filters).length === 0) {
              setSelected(null);
            }
            setResults((previous) => ({
              ...previous,
              [page]: {
                ...previous[page],
                elements: previous[page].elements.map((el) =>
                  el.id === element.id ? element : el,
                ),
              },
            }));
          }}
        />
      </div>
    </main>
  );
}
