import type { AnalysisView } from './analysis-view';
import type { DrawingAnalysis, DrawingElement } from './drawing-analysis';
import { DrawingAnalysisSchema } from './drawing-analysis.schema';
import { intersectionOverUnion, toPageBoundingBox } from './tiles';

export type AnalysisPart = { id: string; view: AnalysisView; analysis: DrawingAnalysis };
export const MERGE_IOU_THRESHOLD = 0.45;
function rank(element: DrawingElement, view: AnalysisView) {
  if (view.kind === 'overview') {
    return 1;
  }
  const b = element.bbox;
  const r = view.bounds;
  const clipped =
    (r.x > 0 && b.x < 0.01) ||
    (r.y > 0 && b.y < 0.01) ||
    (r.x + r.width < 0.999999 && b.x + b.width > 0.99) ||
    (r.y + r.height < 0.999999 && b.y + b.height > 0.99);
  return clipped ? 0 : 2;
}
type Candidate = { element: DrawingElement; rank: number; partId: string };
export function mergeAnalyses(
  parts: AnalysisPart[],
  pageNumber: number,
  warnings: string[] = [],
): DrawingAnalysis {
  const groups: { id: string; winner: Candidate; candidates: Candidate[] }[] = [];
  for (const part of parts) {
    if (part.analysis.pageNumber !== pageNumber) {
      throw new Error('解析結果のページ番号が一致しません。');
    }
    for (const local of part.analysis.elements) {
      const element = { ...local, bbox: toPageBoundingBox(local.bbox, part.view.bounds) };
      const candidate = { element, rank: rank(local, part.view), partId: part.id };
      const rawText = element.rawText;
      const group =
        rawText && /\S/u.test(rawText)
          ? groups.find(
              (existing) =>
                !existing.candidates.some((item) => item.partId === part.id) &&
                existing.winner.element.type === element.type &&
                existing.winner.element.rawText === rawText &&
                intersectionOverUnion(existing.winner.element.bbox, element.bbox) >=
                  MERGE_IOU_THRESHOLD,
            )
          : undefined;
      if (!group) {
        groups.push({
          id: part.view.kind === 'overview' ? element.id : `${part.id}:${element.id}`,
          winner: candidate,
          candidates: [candidate],
        });
      } else {
        group.candidates.push(candidate);
        // Prefer an uncut high-resolution observation, not self-reported confidence.
        if (candidate.rank > group.winner.rank) {
          group.winner = candidate;
        }
      }
    }
  }
  const ids = new Set<string>();
  const elements = groups.map((group) => {
    const selected = group.winner.element;
    const properties = { ...selected.properties };
    for (const { element } of group.candidates) {
      properties.material ??= element.properties.material;
      properties.thicknessMm ??= element.properties.thicknessMm;
      properties.dimensionMm ??= element.properties.dimensionMm;
      properties.roomName ??= element.properties.roomName;
      properties.roomNumber ??= element.properties.roomNumber;
      properties.areaSqm ??= element.properties.areaSqm;
      properties.normalizedText ??= element.properties.normalizedText;
    }
    let id = group.id;
    let suffix = 2;
    while (ids.has(id)) {
      id = `${group.id}-${suffix++}`;
    }
    ids.add(id);
    return { ...selected, id, properties };
  });
  const overview = parts.find((part) => part.view.kind === 'overview');
  return DrawingAnalysisSchema.parse({
    documentType: parts.some((part) => part.analysis.documentType === 'architectural_drawing')
      ? 'architectural_drawing'
      : 'unknown',
    pageNumber,
    summary:
      overview?.analysis.summary ?? 'タイル解析結果（ページ全体の解析は取得できませんでした）',
    elements,
    warnings: [...new Set([...warnings, ...parts.flatMap((part) => part.analysis.warnings)])],
  });
}
