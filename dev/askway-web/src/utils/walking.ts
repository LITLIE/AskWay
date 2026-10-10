import type { ItinerarySummary } from '../api/types';

/** Older BUS summaries did not distinguish known zero from unknown connection walking. */
export function isWalkingComplete(summary: ItinerarySummary): boolean {
  return summary.walkComplete ?? !summary.travelModes.includes('BUS');
}
