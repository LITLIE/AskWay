/** Structured route points and planned activities are different sets, not one total. */
export function routeCountLabel(spotCount: unknown, routeStops?: unknown): string | undefined {
  const pointCount = Array.isArray(routeStops) ? routeStops.length : 0;
  const activityCount = typeof spotCount === 'number' && Number.isInteger(spotCount) && spotCount >= 0 ? spotCount : undefined;
  if (pointCount > 0) {
    return `${pointCount} 个路线点${activityCount === undefined ? '' : ` · ${activityCount} 项额外游览`}`;
  }
  return activityCount === undefined ? undefined : `${activityCount} 个景点`;
}
