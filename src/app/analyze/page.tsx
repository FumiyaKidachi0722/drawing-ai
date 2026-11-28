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
import { WorkflowGuide } from '@/components/analysis/workflow-guide';
import { useDrawingSession } from '@/components/drawing/drawing-session';
import { DrawingViewer } from '@/components/drawing/drawing-viewer';
import { SampleTrialButton } from '@/components/drawing/sample-trial-button';
import {
  ProviderNotice,
  type ProviderState,
  useProviderState,
} from '@/components/provider/provider-status';
import type {
  AnalysisProgress,
  AnalysisRegion,
} from '@/features/drawing-analysis/application/analyze-page';
import type { DrawingAnalysis } from '@/features/drawing-analysis/domain/drawing-analysis';
import { analyzePageImage } from '@/lib/image/analyze-page-image';
import { loadPdf, prepareImage, renderPageToImage } from '@/lib/pdf/render-page-to-image';

export default function AnalyzePage() {
  const { file, sample, autoAnalyze, consumeAutoAnalyze } = useDrawingSession();
  const provider = useProviderState();
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(1);
  const [image, setImage] = useState<{ blob: Blob; page: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [results, setResults] = useState<Record<number, DrawingAnalysis>>({});
  // Which analyzer produced each page's result, and whether the user has saved an edit to it.
  const [resultProviders, setResultProviders] = useState<Record<number, ProviderState>>({});
  const [edited, setEdited] = useState<Record<number, boolean>>({});
  const [filters, setFilters] = useState<ElementFilters>(DEFAULT_ELEMENT_FILTERS);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);
  const [reports, setReports] = useState<Record<number, AnalysisProgress>>({});
  const [region, setRegion] = useState<AnalysisRegion | null>(null);
  const [error, setError] = useState('');
  // The last error came from an analysis request (not from loading the drawing).
  const [analysisFailed, setAnalysisFailed] = useState(false);
  const lock = useRef(false);
  const requestRef = useRef<AbortController | null>(null);
  const analyzeRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    if (!file) {
      return;
    }
    let disposed = false;
    let document: PDFDocumentProxy | undefined;
    setLoading(true);
    setError('');
    setAnalysisFailed(false);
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
    setAnalysisFailed(false);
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
    setAnalysisFailed(false);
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
      setResultProviders((previous) => ({ ...previous, [page]: provider }));
      setEdited((previous) => ({ ...previous, [page]: false }));
      setSelected(null);
    } catch (e) {
      setAnalysisFailed(!controller.signal.aborted);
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
  useEffect(() => {
    analyzeRef.current = analyze;
  });
  // The sample drawing starts by itself (fixed sample mode only); it never repeats.
  useEffect(() => {
    if (!autoAnalyze || loading || busy || error || !image || image.page !== page) {
      return;
    }
    consumeAutoAnalyze();
    void analyzeRef.current();
  }, [autoAnalyze, loading, busy, error, image, page, consumeAutoAnalyze]);
  if (!file) {
    return (
      <main className="upload-page">
        <h1>図面を選択してください</h1>
        <p>
          再読み込みすると、読み込んだ図面と解析結果はクリアされます。トップで図面を選び直してください。
        </p>
        <div className="empty-actions">
          <Link className="button secondary" href="/">
            アップロードへ戻る
          </Link>
          <p className="fine-print">図面がなくても、サンプル図面でここまでの流れを試せます。</p>
          <SampleTrialButton />
        </div>
      </main>
    );
  }
  const analysis = results[page] || null;
  const visibleElements = filterElements(analysis?.elements ?? [], filters);
  const visibleSelected = visibleElements.some((element) => element.id === selected)
    ? selected
    : null;
  const step = !analysis ? 1 : edited[page] ? 4 : visibleSelected ? 3 : 2;
  return (
    <main className="workspace">
      <div className="workspace-toolbar">
        <div>
          <p className="eyebrow">REVIEW WORKSPACE</p>
          <h1>{file.name}</h1>
          {sample && (
            <p className="sample-tag">サンプル図面（架空の平面図・実在の建物ではありません）</p>
          )}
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
      <ProviderNotice />
      <WorkflowGuide step={step} busy={busy} />
      <p className="fine-print">
        表示中のページを全体と拡大領域に分けて解析します。
        {provider === 'test'
          ? '固定サンプルモードでは外部APIを呼ばないため、利用料はかかりません。'
          : '領域数に応じて時間とAPI利用料が増えます。'}
        {analysis && ' 再解析すると、このページの修正内容は上書きされます。'}
      </p>
      {busy && (
        <p role="status">
          {progress
            ? provider === 'test'
              ? `解析中… ${progress.completed} / ${progress.total} 領域完了。`
              : `解析中… ${progress.completed} / ${progress.total} 領域完了。1領域に数分かかる場合があります（最大10分）。この画面でお待ちください。中止ボタンで停止できます。`
            : '解析画像を準備中…'}
        </p>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
          {analysisFailed && provider === 'openai' && (
            <small className="error-hint">
              実API（OpenAI連携）での解析に失敗しました。.env.local
              のAPIキー・モデル名と利用上限を確認してください。APIなしで操作を試すには、DRAWING_ANALYZER_PROVIDER=test
              にして開発サーバーを再起動します。
            </small>
          )}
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
          provider={resultProviders[page] ?? provider}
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
            setEdited((previous) => ({ ...previous, [page]: true }));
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
