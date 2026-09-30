import type { DrawingElement } from './drawing-analysis';

/** Review hints, not a measure of detection accuracy or missing entities. */
export function reviewReasons(element: DrawingElement): string[] {
  const reasons: string[] = [];
  if (element.type === 'unknown') {
    reasons.push('種類を判別できません');
  }
  if (element.confidence === null) {
    reasons.push('AI confidenceが不明です');
  } else if (element.confidence < 0.7) {
    reasons.push('AI confidenceが0.7未満です');
  }
  if (element.type === 'room' && !element.properties.roomName?.trim()) {
    reasons.push('室名が未取得です');
  }
  if (element.type === 'dimension' && element.properties.dimensionMm === null) {
    reasons.push('寸法値が未取得です');
  }
  return reasons;
}
