/** Live route capability check; writes only booleans/counts, never keys or provider geometry. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const project = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspace = resolve(project, '../..');
const evidence = resolve(project, process.env.ASKWAY_EVIDENCE_DIR || 'docs/amap-visualization-2026-10-30');
const suffix = relative(workspace, evidence);
if (isAbsolute(suffix) || suffix === '..' || suffix.startsWith(`..${sep}`)) throw Error('Evidence must remain in the workspace');
process.env.LOG_LEVEL = 'silent';
process.env.NODE_DISABLE_COMPILE_CACHE = '1';
const require = createRequire(resolve(project, 'askway-server/package.json'));
const config = require('dotenv').parse(readFileSync(resolve(project, 'askway-server/.env'), 'utf8'));
const { AmapMapProvider } = await import(pathToFileURL(resolve(project, 'askway-server/dist/modules/map/amap.js')).href);
const fallback = { kind: 'local', isOnline: () => false, async routeTime(_a, _b, mode) { return { source: 'estimate', mode, seconds: 1, meters: 1 }; } };
const provider = new AmapMapProvider(fallback, { apiKey: config.AMAP_WEB_KEY || '', baseUrl: 'https://restapi.amap.com', timeoutMs: 6000 });
const result = {
  checkedAt: new Date().toISOString(), rawProviderDataWritten: false,
  androidTilesTested: false, configured: provider.isOnline(), checks: [],
};
if (provider.isOnline()) {
  for (const mode of ['WALK', 'BIKE', 'BUS']) {
    try {
      const route = await provider.routeTime({ lat: 22.2608, lng: 113.5788 }, { lat: 22.2755, lng: 113.5733 }, mode,
        { tripDate: '2026-10-30', departTime: '09:00' });
      result.checks.push({
        mode, liveProvider: route.source === 'amap',
        durationValid: Number.isFinite(route.seconds) && route.seconds >= 0,
        distanceValid: Number.isFinite(route.meters) && route.meters >= 0,
        geometryAvailable: Boolean(route.polyline),
        geometryPointCount: route.polyline ? route.polyline.split(';').length : 0,
        alternativeGeometryPointCounts: (route.alternatives || []).map(alternative =>
          alternative.polyline ? alternative.polyline.split(';').length : 0),
        stepCount: route.steps?.length || 0, transitLineCount: route.transitLines?.length || 0,
        fareAvailable: Boolean(route.fare), walkingComponentAvailable: Number.isFinite(route.walkingMeters),
      });
    } catch (error) {
      result.checks.push({ mode, liveProvider: false, errorKind: error?.code ? `business-${error.code}` : error?.name || 'Error' });
    }
  }
}
// Metrics alone cannot prove roads survive parsing. A selected bus option may
// legitimately have a gap, so also inspect the supplied alternatives without
// changing route preference or presenting them as the selected journey.
result.passed = result.configured && result.checks.length === 3 && result.checks.every(c =>
  c.liveProvider && c.durationValid && c.distanceValid &&
  (c.geometryPointCount >= 2 || c.mode === 'BUS' && c.alternativeGeometryPointCounts.some(count => count >= 2)));
mkdirSync(evidence, { recursive: true });
writeFileSync(resolve(evidence, 'amap-live-capabilities.json'), JSON.stringify(result, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(result, null, 2));
if (!result.passed) process.exitCode = 1;
