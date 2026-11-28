'use client';
import { createContext, useContext, useEffect, useState } from 'react';

import type { ProviderStatus } from '@/features/drawing-analysis/domain/provider-mode';

/** What the screen knows about the analyzer: the server setting, or why it is not known yet. */
export type ProviderState = ProviderStatus | 'loading' | 'unreachable';

export const providerCopy: Record<
  ProviderState,
  { badge: string; title: string; detail: string; result: string | null }
> = {
  test: {
    badge: '固定サンプル（Test Provider）',
    title: 'いまは「固定サンプル」モードです。実AIの結果ではありません。',
    detail:
      '外部のAI（OpenAI）は呼びません。APIキーは不要です。どの図面を読み込んでも、決まった抽出結果（壁記号 W-01 の1件）を返し、図面の内容は解析しません。画面の操作の流れを確かめるためのモードです。',
    result: '固定サンプルの結果です。実AIの結果ではありません。',
  },
  openai: {
    badge: '実API（OpenAI連携）',
    title: '実API（OpenAI連携）で解析します。',
    detail:
      '表示中のページの画像をOpenAIのAPIへ送信して解析します。API利用料が発生し、結果にはAIの読み取り誤りが含まれる場合があります（精度は未検証です）。送信してよい図面だけを使ってください。',
    result: '実API（OpenAI）の結果です。誤りを含む場合があるため、必ず図面と見比べてください。',
  },
  invalid: {
    badge: 'Provider設定エラー',
    title: 'Providerの設定が正しくありません。',
    detail:
      '.env.local の DRAWING_ANALYZER_PROVIDER を test または openai にして、開発サーバーを再起動してください。設定が直るまで解析は実行できません。',
    result: null,
  },
  loading: {
    badge: 'モード確認中…',
    title: '解析モードを確認しています…',
    detail: '',
    result: null,
  },
  unreachable: {
    badge: 'モード不明',
    title: 'サーバーから解析モードを取得できませんでした。',
    detail:
      '開発サーバーが起動しているか確認し、ページを再読み込みしてください。固定サンプルか実APIかを判断できません。',
    result: null,
  },
};

const ProviderStateContext = createContext<ProviderState>('loading');

export function ProviderStatusProvider({
  children,
  initial = 'loading',
}: {
  children: React.ReactNode;
  initial?: ProviderState;
}) {
  const [state, setState] = useState<ProviderState>(initial);
  useEffect(() => {
    if (initial !== 'loading') {
      return;
    }
    const controller = new AbortController();
    fetch('/api/provider', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        const data: unknown = await response.json();
        const provider =
          typeof data === 'object' && data !== null && 'provider' in data ? data.provider : null;
        if (
          !response.ok ||
          !(provider === 'test' || provider === 'openai' || provider === 'invalid')
        ) {
          throw new Error('Unexpected provider response');
        }
        setState(provider);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState('unreachable');
        }
      });
    return () => controller.abort();
  }, [initial]);
  return <ProviderStateContext.Provider value={state}>{children}</ProviderStateContext.Provider>;
}

export function useProviderState() {
  return useContext(ProviderStateContext);
}

/** Always-visible mode indicator for the header. */
export function ProviderBadge() {
  const state = useProviderState();
  return (
    <span className="provider-badge" data-provider={state} data-testid="provider-badge">
      <span className="provider-badge-label">解析モード</span>
      <strong>{providerCopy[state].badge}</strong>
    </span>
  );
}

/** Explains what the current mode will and will not do. */
export function ProviderNotice() {
  const state = useProviderState();
  const copy = providerCopy[state];
  return (
    <section
      className="provider-notice"
      data-provider={state}
      data-testid="provider-notice"
      aria-label="解析モードの説明"
    >
      <strong>{copy.title}</strong>
      {copy.detail && <p>{copy.detail}</p>}
    </section>
  );
}
