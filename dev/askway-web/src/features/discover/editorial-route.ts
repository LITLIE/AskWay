/** Match the existing server and Android directory-route contract. */
export const EDITORIAL_STAY_MAX = 1440;
export function parseEditorialStay(value: string): number {
  return value.trim() === '' ? Number.NaN : Number(value);
}
export function validEditorialStops(stops: readonly { attractionId: string; stayMinutes: number }[]): boolean {
  return stops.length >= 2 && stops.length <= 7 &&
    new Set(stops.map(stop => stop.attractionId)).size === stops.length &&
    stops.every(stop => stop.attractionId.trim() !== '' && Number.isInteger(stop.stayMinutes) && stop.stayMinutes >= 0 && stop.stayMinutes <= EDITORIAL_STAY_MAX);
}
