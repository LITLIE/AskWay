import type { JourneyView } from '../api/types';

/** Saved cross-device routes must be rebuildable from the owned attraction catalog. */
export function tripSaveBlockReason(journey?: JourneyView | null): string | null {
  if (!journey) return null;
  if (!journey.origin || !journey.destination) {
    return '当前方案缺少起终点信息，暂时无法跨端保存。请在出行条件中选择景点库内的起终点，确认后重新生成；原方案仍可查看。';
  }
  const outside = [
    !journey.origin.attractionId ? `起点「${journey.origin.name}」` : null,
    !journey.destination.attractionId ? `终点「${journey.destination.name}」` : null,
  ].filter(Boolean);
  return outside.length
    ? `${outside.join('和')}不在自有景点库中，当前方案暂不支持跨端保存，可继续在线预览。请在出行条件中改选景点库内的起终点，确认后重新生成。`
    : null;
}
