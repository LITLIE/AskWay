/** Six bounded read-only AMap requests. No raw provider payload or key is written. */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const evidence = dirname(fileURLToPath(import.meta.url));
const project = resolve(evidence, '../..');
const require = createRequire(resolve(project, 'askway-server/package.json'));
const dotenv = require('dotenv');
const settings = dotenv.parse(readFileSync(resolve(project, 'askway-server/.env'), 'utf8'));
const key = settings.AMAP_WEB_KEY?.trim();
const record = { date: '2026-10-09', configuredProvider: settings.MAP_PROVIDER ?? 'local', keyPresent: Boolean(key),
  requests: [], rawProviderDataWritten: false };
async function query(path, params) {
  const start = Date.now();
  try {
    const url = new URL(path, 'https://restapi.amap.com');
    for (const [name, value] of Object.entries({ ...params, key })) url.searchParams.set(name, value);
    const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
    const json = await response.json();
    const ok = path.startsWith('/v4/') ? Number(json.errcode) === 0 : json.status === '1';
    const item = { endpoint: path, httpStatus: response.status, ok, infoCode: json.infocode ?? json.errcode,
      elapsedMs: Date.now() - start };
    record.requests.push(item);
    return { json, item };
  } catch (error) {
    const item = { endpoint: path, ok: false, errorType: error.name, elapsedMs: Date.now() - start };
    record.requests.push(item); return { json: {}, item };
  }
}
if (key) {
  const points = [];
  for (const name of ['海滨泳场', '珠海渔女', '野狸岛']) {
    const { json, item } = await query('/v3/place/text', { keywords: name, city: '440400', citylimit: 'true', offset: '5', extensions: 'all' });
    item.queryLabel = name;
    item.resultCount = Array.isArray(json.pois) ? json.pois.length : 0;
    const poi = json.pois?.find(p => typeof p.location === 'string' && p.location.includes(','));
    if (poi) points.push(poi.location);
    item.fieldsAvailable = poi ? ['id', 'name', 'location', 'address', 'business_area', 'entr_location', 'exit_location'].filter(f => poi[f] !== undefined && poi[f] !== '' && (!Array.isArray(poi[f]) || poi[f].length)) : [];
    item.hasOpeningInfo = Boolean(poi?.biz_ext?.open_time || poi?.business?.opentime_today);
  }
  if (points.length >= 2) {
    const params = { origin: points[0], destination: points[1] };
    for (const endpoint of ['/v3/direction/walking', '/v4/direction/bicycling', '/v5/direction/transit/integrated']) {
      const extra = endpoint.includes('transit') ? { city1: '440400', city2: '440400', show_fields: 'cost,polyline,navi', AlternativeRoute: '2' } : {};
      const { json, item } = await query(endpoint, { ...params, ...extra });
      const route = endpoint.startsWith('/v4/') ? json.data : json.route;
      const choice = route?.paths?.[0] ?? route?.transits?.[0];
      item.routeCount = route?.paths?.length ?? route?.transits?.length ?? 0;
      item.fieldsAvailable = choice ? Object.keys(choice).filter(f => ['distance', 'duration', 'cost', 'walking_distance', 'nightflag', 'steps', 'segments', 'polyline'].includes(f)) : [];
      item.costFieldsAvailable = choice?.cost && typeof choice.cost === 'object' ? Object.keys(choice.cost) : [];
      item.hasSteps = Boolean(choice?.steps?.length || choice?.segments?.length);
    }
  }
} else record.skipped = 'No existing server key configured';
writeFileSync(resolve(evidence, 'amap-capability-evidence.json'), JSON.stringify(record, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(record, null, 2));
