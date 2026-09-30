import type {
  AnalysisProgress,
  AnalysisRegion,
} from '@/features/drawing-analysis/application/analyze-page';
import { reviewReasons } from '@/features/drawing-analysis/domain/analysis-review';
import type { DrawingAnalysis } from '@/features/drawing-analysis/domain/drawing-analysis';

const statusLabels = {
  pending: '未実行',
  running: '解析中',
  succeeded: '成功',
  failed: '失敗',
  cancelled: '中止',
};
export function AnalysisDetails({
  analysis,
  progress,
  onRegionSelect,
}: {
  analysis: DrawingAnalysis | null;
  progress?: AnalysisProgress;
  onRegionSelect?: (region: AnalysisRegion | null) => void;
}) {
  const reviewCount = analysis?.elements.filter(
    (element) => reviewReasons(element).length > 0,
  ).length;
  const types = new Map<string, number>();
  for (const element of analysis?.elements ?? []) {
    types.set(element.type, (types.get(element.type) ?? 0) + 1);
  }
  return (
    <section className="analysis-details" aria-label="解析の内訳">
      {analysis && (
        <>
          <p>
            <strong>
              検出 {analysis.elements.length}件 ／ 要確認 {reviewCount}件
            </strong>
          </p>
          <p className="fine-print">
            表示中の結果の件数です。要確認は検出件数の内数です。未検出数・検出率は正解データがないため算出できません。
          </p>
          <details>
            <summary>種類別の件数・要確認の基準</summary>
            <ul>
              {[...types].map(([type, count]) => (
                <li key={type}>
                  {type}: {count}件
                </li>
              ))}
            </ul>
            <p className="fine-print">
              種類不明、AI
              confidenceが不明または0.7未満、室名・寸法値の未取得を要確認としています。AI
              confidenceは自己申告値です。室番号や面積など、図面に記載がない場合もある項目は未取得だけで要確認にはしません。
            </p>
          </details>
        </>
      )}
      {progress && (
        <details open={progress.regions.some((r) => r.status === 'failed')}>
          <summary>
            直近の解析状況：成功 {progress.regions.filter((r) => r.status === 'succeeded').length}{' '}
            ／ 失敗 {progress.regions.filter((r) => r.status === 'failed').length} ／ 全
            {progress.total}領域
          </summary>
          <p className="fine-print">
            領域の成功は検出漏れがないことを保証しません。件数は重複統合前です。再解析が失敗・中止した場合、表示中の結果は前回のものです。
          </p>
          <ul>
            {progress.regions.map((region) => (
              <li key={region.id}>
                <button className="secondary" onClick={() => onRegionSelect?.(region)}>
                  {region.label}の位置
                </button>{' '}
                {statusLabels[region.status]}
                {region.elementCount !== null && ` · ${region.elementCount}件`}
                {region.error && <p className="warning">{region.error}</p>}
              </li>
            ))}
          </ul>
          <button className="secondary" onClick={() => onRegionSelect?.(null)}>
            領域の強調を解除
          </button>
        </details>
      )}
    </section>
  );
}
