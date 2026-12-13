/**
 * Bounded, repeatable live AMap acceptance probe.
 * Run from dev: node scripts/verify-route-live.mjs
 * Uses the existing build/dependencies and reads the server .env. All files are
 * written beneath this workspace. Provider payloads, geometry, instructions,
 * credentials and signed receipts exist only in process memory.
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';

const project = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspace = realpathSync(resolve(project, '..', '..'));
const reportDirectory = resolve(project, 'docs/route-upgrade-2026-10-31/live');
const tempBase = resolve(workspace, '.agent_tmp/route-live');
const runTag = new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID().slice(0, 8);
const temporaryDirectory = resolve(tempBase, runTag);
const databasePath = resolve(temporaryDirectory, 'owned-catalog.sqlite');
function assertInsideWorkspace(path) {
  const rel = relative(workspace, resolve(path));
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error('WORKSPACE_CONTAINMENT_FAILED');
  let ancestor = resolve(path);
  while (!existsSync(ancestor)) ancestor = dirname(ancestor);
  const realRelative = relative(workspace, realpathSync(ancestor));
  if (realRelative.startsWith('..') || isAbsolute(realRelative)) throw new Error('WORKSPACE_REALPATH_CONTAINMENT_FAILED');
}
for (const path of [reportDirectory, tempBase, temporaryDirectory, databasePath]) assertInsideWorkspace(path);
// Set all write-sensitive runtime settings before importing application code.
process.env.DB_PATH = databasePath;
process.env.TEMP = temporaryDirectory;
process.env.TMP = temporaryDirectory;
process.env.NODE_DISABLE_COMPILE_CACHE = '1';
process.env.LOG_LEVEL = 'silent';
process.env.NODE_ENV = 'test';
process.env.MAP_PROVIDER = 'local';
mkdirSync(temporaryDirectory, { recursive: true });
mkdirSync(reportDirectory, { recursive: true });
if (realpathSync(temporaryDirectory) !== temporaryDirectory) throw new Error('TEMP_REALPATH_MISMATCH');
const require = createRequire(resolve(project, 'askway-server/package.json'));
const modes = ['WALK', 'BIKE', 'BUS', 'DRIVE', 'TAXI'];
const tripDate = '2026-11-01';
const departTime = '08:00';
const selectedIds = ['ZS-001', 'ZS-002', 'ZS-003', 'ZS-004', 'ZS-005', 'ZS-006', 'ZS-007'];
const originalFetch = globalThis.fetch;
let closeDatabase;
let phase = { stage: 'SETUP' };
let activeRequests = 0;
let maximumActiveRequests = 0;
let rawCapture;
const waiters = [];
const httpRecords = [];
const providerReasons = new Set(['UNCONFIGURED', 'TIMEOUT', 'NO_RESULT', 'GEOMETRY_GAP', 'PARSE_FAILED', 'NETWORK_ERROR', 'INVALID_KEY', 'OFFLINE_GEOMETRY']);
const gapReasons = new Set(['MISSING_POLYLINE', 'INVALID_COORDINATE', 'DISCONNECTED_STEPS', 'INSUFFICIENT_POINTS', 'UNSUPPORTED_COMPONENT']);
const safeNames = new Set(['Error', 'TypeError', 'SyntaxError', 'AbortError', 'TimeoutError', 'AppError', 'ZodError', 'SqliteError', 'SolveDeadlineError']);
function safeError(error) {
  const name = safeNames.has(error?.name) ? error.name : 'Error';
  const code = Number.isInteger(error?.code) ? error.code : undefined;
  return { name, ...(code !== undefined ? { code } : {}) };
}
function safeReason(value) { return providerReasons.has(value) ? value : undefined; }
function fieldsOf(json, pathname) {
  const path = (pathname.includes('bicycling') ? json?.data : json?.route)?.paths?.[0];
  const steps = Array.isArray(path?.steps) ? path.steps : [];
  return {
    route: !!json?.route,
    paths: Array.isArray((pathname.includes('bicycling') ? json?.data : json?.route)?.paths),
    transits: Array.isArray(json?.route?.transits),
    pathDuration: Object.hasOwn(path ?? {}, 'duration'),
    pathCostDuration: Object.hasOwn(path?.cost ?? {}, 'duration'),
    taxiCost: Object.hasOwn(json?.route ?? {}, 'taxi_cost'),
    steps: Array.isArray(path?.steps),
    instruction: steps.some(step => Object.hasOwn(step ?? {}, 'instruction')),
    roadName: steps.some(step => Object.hasOwn(step ?? {}, 'road_name')),
    stepDistance: steps.some(step => Object.hasOwn(step ?? {}, 'step_distance')),
    navi: steps.some(step => Object.hasOwn(step ?? {}, 'navi')),
    polyline: steps.some(step => Object.hasOwn(step ?? {}, 'polyline')),
  };
}
function responseReason(json, pathname, status) {
  if (status === 401 || status === 403) return 'INVALID_KEY';
  if (status < 200 || status >= 300) return 'NETWORK_ERROR';
  if (pathname.startsWith('/v4/') ? Number(json?.errcode) === 0 : json?.status === '1') return undefined;
  const code = String(json?.infocode ?? json?.errcode ?? '');
  return ['10001', '10002', '10004', '10005', '10006', '10007', '10008', '10009', '10012', '10013', '10016', '10017'].includes(code)
    ? 'INVALID_KEY' : 'NO_RESULT';
}
// A semaphore also protects future planner implementations from exceeding the
// acceptance run's three-request concurrency ceiling. No request URL is logged.
globalThis.fetch = async (input, options) => {
  const capturedPhase = { ...phase };
  const capturedRaw = rawCapture;
  if (activeRequests >= 3) await new Promise(resolveWait => waiters.push(resolveWait));
  activeRequests++;
  maximumActiveRequests = Math.max(maximumActiveRequests, activeRequests);
  const pathname = new URL(typeof input === 'string' ? input : input.url ?? input).pathname;
  const record = { ...capturedPhase, pathname };
  httpRecords.push(record);
  try {
    const response = await originalFetch(input, options);
    // The cloned body is discarded after reducing it to permitted metadata.
    const json = await response.clone().json();
    record.fieldsExist = fieldsOf(json, pathname);
    const reason = responseReason(json, pathname, response.status);
    if (reason) record.reason = reason;
    if (capturedRaw && capturedPhase.stage === 'A2') capturedRaw.json = json;
    return response;
  } catch (error) {
    record.error = safeError(error);
    record.reason = ['TimeoutError', 'AbortError'].includes(error?.name) ? 'TIMEOUT'
      : error instanceof SyntaxError ? 'PARSE_FAILED' : 'NETWORK_ERROR';
    throw error;
  } finally {
    activeRequests--;
    waiters.shift()?.();
  }
};
function distribution(routes) {
  const moving = routes.filter(route => !route.noMovement);
  const geometry = { FULL: 0, PARTIAL: 0, NONE: 0 };
  const source = { amap: 0, estimate: 0 };
  for (const route of moving) {
    geometry[['FULL', 'PARTIAL', 'NONE'].includes(route.geometryQuality) ? route.geometryQuality : 'NONE']++;
    source[route.source === 'amap' ? 'amap' : 'estimate']++;
  }
  return {
    denominatorExcludesNoMovement: true,
    movingLegCount: moving.length,
    excludedNoMovementCount: routes.length - moving.length,
    geometry,
    source,
    amapPercent: moving.length ? Number((source.amap * 100 / moving.length).toFixed(2)) : null,
    fullGeometryPercent: moving.length ? Number((geometry.FULL * 100 / moving.length).toFixed(2)) : null,
  };
}
function routeMetadata(route) {
  const reasonCounts = {};
  for (const gap of route.gaps ?? []) if (gapReasons.has(gap.reason)) reasonCounts[gap.reason] = (reasonCounts[gap.reason] ?? 0) + 1;
  return {
    ...(Number.isInteger(route.seq) ? { seq: route.seq } : {}),
    mode: route.mode,
    seconds: Number.isFinite(route.seconds) ? route.seconds : null,
    noMovement: !!route.noMovement,
    source: route.source === 'amap' ? 'amap' : 'estimate',
    geometryQuality: ['FULL', 'PARTIAL', 'NONE'].includes(route.geometryQuality) ? route.geometryQuality : 'NONE',
    geometrySegmentCount: route.geometrySegments?.length ?? 0,
    gapCount: route.gaps?.length ?? 0,
    gapReasonCounts: reasonCounts,
    stepCount: route.steps?.length ?? 0,
    alternativeCount: route.alternatives?.length ?? 0,
    ...(safeReason(route.degradationReason) ? { degradationReason: route.degradationReason } : {}),
  };
}
function httpSummary(stage, mode) {
  const records = httpRecords.filter(row => (!stage || row.stage === stage) && (!mode || row.mode === mode));
  const reasons = {};
  for (const row of records) if (row.reason) reasons[row.reason] = (reasons[row.reason] ?? 0) + 1;
  return { queryCount: records.length, errorCount: records.filter(row => row.reason).length, reasonCounts: reasons };
}
const report = {
  startedAt: new Date().toISOString(),
  tripDate,
  departTime,
  requestedAttractionCount: selectedIds.length,
  generationTimeoutMs: 5000,
  refreshTimeoutMs: 3000,
  maximumConfiguredHttpConcurrency: 3,
  providerPayloadsPersisted: false,
  rawNeverSaved: true,
  geometryPersisted: false,
  rawInstructionsPersisted: false,
  credentialsPersisted: false,
  businessDatabaseWritten: false,
  businessAccountCreated: false,
  uiRenderingVerified: false,
  realDeviceVerified: false,
  main: [],
  a2: [],
  refresh: [],
};
try {
  const env = require('dotenv').parse(readFileSync(resolve(project, 'askway-server/.env'), 'utf8'));
  const apiKey = env.AMAP_WEB_KEY ?? process.env.AMAP_WEB_KEY ?? '';
  const baseUrl = env.AMAP_WEB_BASE ?? 'https://restapi.amap.com';
  report.providerConfigured = apiKey.length > 0;
  if (!apiKey) throw new Error('PROVIDER_UNCONFIGURED');
  const importBuilt = async path => import(pathToFileURL(resolve(project, 'askway-server/dist', path)).href);
  const database = await importBuilt('db/index.js');
  closeDatabase = database.closeDatabase;
  if (database.resolveDbPath() !== databasePath) throw new Error('DATABASE_ISOLATION_FAILED');
  const { runSeed } = await importBuilt('db/seed.js');
  runSeed();
  const { listAttractions } = await importBuilt('modules/content/service.js');
  const all = listAttractions();
  const attractions = selectedIds.map(id => all.find(attraction => attraction.attractionId === id));
  if (attractions.some(attraction => !attraction)) throw new Error('OWNED_CATALOG_MISSING');
  const origin = attractions.find(attraction => attraction.attractionId === 'ZS-006');
  const destination = attractions.find(attraction => attraction.attractionId === 'ZS-004');
  report.catalogAttractionCount = attractions.length;
  report.originAndDestinationFromOwnedCatalog = !!origin && !!destination;
  report.originAndDestinationInMustVisit = true;
  const { AmapMapProvider } = await importBuilt('modules/map/amap.js');
  const { LocalMapProvider } = await importBuilt('modules/map/local.js');
  const { generateFromPreference } = await importBuilt('modules/planner/service.js');
  const { queryRouteWithBudget } = await importBuilt('modules/map/route-query.js');
  const { preferenceGuardSchema } = await importBuilt('shared/validation.js');
  const provider = new AmapMapProvider(new LocalMapProvider(), { apiKey, baseUrl, timeoutMs: 3000, cacheTtlMs: 0 });
  const now = new Date().toISOString();
  const probeUid = 'route-live-probe-' + randomUUID();
  const plans = [];
  for (const mode of modes) {
    phase = { stage: 'MAIN', mode };
    const pref = {
      prefId: 'route-live-preference-' + mode,
      userId: probeUid,
      tripDate,
      departTime,
      durationLimit: 900,
      origin: origin.name,
      destination: destination.name,
      budgetScope: 'PER_GROUP',
      budgetAmount: 10000,
      partySize: 2,
      walkLimit: 200000,
      mustVisit: [...selectedIds],
      avoidVisit: [],
      petNeed: false,
      allowedModes: [mode],
      fieldNotes: {},
      unresolvedPlaces: { mustVisit: [], avoidVisit: [] },
      fieldStates: Object.fromEntries(['tripDate', 'departTime', 'durationLimit', 'origin', 'destination', 'budgetScope', 'budgetAmount', 'partySize', 'walkLimit', 'mustVisit', 'avoidVisit', 'petNeed', 'allowedModes'].map(field => [field, 'CONFIRMED'])),
      status: 'CONFIRMED',
      createdAt: now,
      updatedAt: now,
    };
    preferenceGuardSchema.parse(pref);
    const started = Date.now();
    try {
      const plan = await generateFromPreference(pref, { provider, attractions, timeoutMs: 5000 });
      const legs = plan.legs ?? [];
      const activityIds = new Set(plan.activities.map(activity => activity.attractionId));
      const coverageComplete = selectedIds.every(id => activityIds.has(id)) && plan.activities.length === selectedIds.length;
      const modeCorrect = legs.every(leg => leg.mode === mode);
      const completeCandidatePassed = coverageComplete && modeCorrect && plan.routeComplete === true && plan.validation.passed === true;
      const { planReceipt: _receipt, ...payload } = plan;
      const payloadBytesExcludingReceipt = Buffer.byteLength(JSON.stringify(payload), 'utf8');
      const twoPlanPreviewEstimatedBytes = 2 * payloadBytesExcludingReceipt;
      const receiptPayloadLimitBytes = 768 * 1024;
      report.main.push({
        mode,
        elapsedMs: Date.now() - started,
        status: plan.status,
        activityCount: plan.activities.length,
        legCount: legs.length,
        zeroMovementLegCount: legs.filter(leg => leg.noMovement).length,
        mustVisitCoverageComplete: coverageComplete,
        selectedModeMatchesEveryLeg: modeCorrect,
        routeComplete: plan.routeComplete === true,
        validationPassed: plan.validation.passed === true,
        completeCandidatePassed,
        payloadBytesExcludingReceipt,
        twoPlanPreviewEstimatedBytes,
        receiptPayloadLimitBytes,
        payloadBelowReceiptLimit: payloadBytesExcludingReceipt < receiptPayloadLimitBytes,
        twoPlanPreviewEstimateBelowReceiptLimit: twoPlanPreviewEstimatedBytes < receiptPayloadLimitBytes,
        receiptExists: typeof plan.planReceipt === 'string' && plan.planReceipt.length > 0,
        distribution: distribution(legs),
        legs: legs.map(routeMetadata),
        http: httpSummary('MAIN', mode),
        ...(!completeCandidatePassed ? { failureReason: 'NO_COMPLETE_VALID_SEVEN_ATTRACTION_CANDIDATE' } : {}),
      });
      plans.push({ mode, plan });
    } catch (error) {
      report.main.push({ mode, elapsedMs: Date.now() - started, status: 'FAILED', completeCandidatePassed: false, failureReason: 'GENERATION_ERROR', error: safeError(error), http: httpSummary('MAIN', mode) });
    }
  }
  // Three genuinely live responses. Compare every raw instruction against the
  // corresponding parsed step while both stay solely in this process's memory.
  const from = { lat: origin.lat, lng: origin.lng };
  const to = { lat: destination.lat, lng: destination.lng };
  for (const mode of ['WALK', 'BIKE', 'DRIVE']) {
    phase = { stage: 'A2', mode };
    rawCapture = {};
    const started = Date.now();
    try {
      const route = await provider.routeTime(from, to, mode, { tripDate, departTime, alternatives: 1, deadlineMs: Date.now() + 3000, signal: AbortSignal.timeout(3000) });
      const rawPath = (mode === 'BIKE' ? rawCapture.json?.data : rawCapture.json?.route)?.paths?.[0];
      const rawSteps = Array.isArray(rawPath?.steps) ? rawPath.steps : [];
      const parsedSteps = route.steps ?? [];
      const checks = rawSteps.map((step, index) => ({
        seq: index + 1,
        instructionFieldExists: Object.hasOwn(step ?? {}, 'instruction'),
        instructionIsString: typeof step?.instruction === 'string',
        exactInstructionMatch: typeof step?.instruction === 'string' && parsedSteps[index]?.instruction === step.instruction,
      }));
      const exactInstructionPreservationPassed = route.source === 'amap' && rawSteps.length > 0 && rawSteps.length === parsedSteps.length && checks.every(check => check.instructionFieldExists && check.exactInstructionMatch);
      report.a2.push({ mode, elapsedMs: Date.now() - started, status: exactInstructionPreservationPassed ? 'PASS' : 'FAIL', source: route.source, rawStepCount: rawSteps.length, parsedStepCount: parsedSteps.length, exactInstructionPreservationPassed, checks, http: httpSummary('A2', mode), ...routeMetadata(route) });
    } catch (error) {
      report.a2.push({ mode, elapsedMs: Date.now() - started, status: 'FAIL', exactInstructionPreservationPassed: false, error: safeError(error), http: httpSummary('A2', mode) });
    } finally { rawCapture = undefined; }
  }
  // Refresh only legs actually present in the main results. Metadata is kept
  // separately, and never replaces the original main acceptance report.
  for (const { mode, plan } of plans) {
    const originalLegs = plan.legs ?? [];
    const targets = originalLegs.filter(leg => !leg.noMovement && leg.geometryQuality !== 'FULL');
    const refreshed = new Map();
    let cursor = 0;
    phase = { stage: 'REFRESH', mode };
    await Promise.all(Array.from({ length: Math.min(3, targets.length) }, async () => {
      while (cursor < targets.length) {
        const leg = targets[cursor++];
        try {
          const localTime = new Date(Date.parse(leg.plannedDepart) + 8 * 3600000).toISOString();
          const route = await queryRouteWithBudget(probeUid, provider, leg.from.coord, leg.to.coord, leg.mode, { tripDate, departTime: localTime.slice(11, 16), alternatives: 3 });
          refreshed.set(leg.seq, route);
        } catch (error) { refreshed.set(leg.seq, { ...leg, refreshError: safeError(error) }); }
      }
    }));
    report.refresh.push({
      mode,
      attemptedLegCount: targets.length,
      noGeneratedLegsAvailable: originalLegs.length === 0,
      before: distribution(originalLegs),
      after: distribution(originalLegs.map(leg => refreshed.get(leg.seq) ?? leg)),
      legs: targets.map(leg => ({ seq: leg.seq, before: routeMetadata(leg), after: routeMetadata(refreshed.get(leg.seq) ?? leg), ...(refreshed.get(leg.seq)?.refreshError ? { error: refreshed.get(leg.seq).refreshError } : {}) })),
      http: httpSummary('REFRESH', mode),
    });
  }
  report.completeSevenAttractionCandidateModeCount = report.main.filter(row => row.completeCandidatePassed).length;
  report.a2ExactInstructionModeCount = report.a2.filter(row => row.exactInstructionPreservationPassed).length;
  report.a1MainPlanningStatus = report.completeSevenAttractionCandidateModeCount === modes.length ? 'PASS' : 'FAIL';
  report.a2InstructionStatus = report.a2ExactInstructionModeCount === 3 ? 'PASS' : 'FAIL';
} catch (error) {
  report.setupStatus = 'FAIL';
  report.setupError = safeError(error);
} finally {
  globalThis.fetch = originalFetch;
  rawCapture = undefined;
  try { closeDatabase?.(); } catch (error) { report.cleanupError = safeError(error); }
  try {
    assertInsideWorkspace(temporaryDirectory);
    if (existsSync(temporaryDirectory)) {
      if (realpathSync(temporaryDirectory) !== temporaryDirectory) throw new Error('TEMP_REALPATH_MISMATCH');
      rmSync(temporaryDirectory, { recursive: true, force: true });
    }
    report.temporaryDatabaseRemoved = !existsSync(temporaryDirectory);
  } catch (error) { report.cleanupError = safeError(error); }
  report.finishedAt = new Date().toISOString();
  report.maximumObservedHttpConcurrency = maximumActiveRequests;
  report.http = httpSummary();
  report.httpRequests = httpRecords;
  report.passed = report.a1MainPlanningStatus === 'PASS' && report.a2InstructionStatus === 'PASS' && report.temporaryDatabaseRemoved === true && maximumActiveRequests <= 3;
  writeFileSync(resolve(reportDirectory, `route-live-${runTag}.json`), JSON.stringify(report, null, 2) + '\n', 'utf8');
  // stdout has only the same permitted metadata saved above.
  console.log(JSON.stringify({
    startedAt: report.startedAt, finishedAt: report.finishedAt, passed: report.passed,
    a1MainPlanningStatus: report.a1MainPlanningStatus, a2InstructionStatus: report.a2InstructionStatus,
    main: report.main.map(({ mode, elapsedMs, status, activityCount, legCount, zeroMovementLegCount,
      distribution, completeCandidatePassed, payloadBytesExcludingReceipt, twoPlanPreviewEstimatedBytes,
      receiptPayloadLimitBytes, payloadBelowReceiptLimit, twoPlanPreviewEstimateBelowReceiptLimit, http, error }) => ({
      mode, elapsedMs, status, activityCount, legCount, zeroMovementLegCount, distribution,
      completeCandidatePassed, payloadBytesExcludingReceipt, twoPlanPreviewEstimatedBytes,
      receiptPayloadLimitBytes, payloadBelowReceiptLimit, twoPlanPreviewEstimateBelowReceiptLimit, http, error,
    })),
    a2: report.a2.map(({ mode, status, rawStepCount, parsedStepCount, exactInstructionPreservationPassed, error }) => ({
      mode, status, rawStepCount, parsedStepCount, exactInstructionPreservationPassed, error,
    })),
    refresh: report.refresh.map(({ mode, attemptedLegCount, before, after, http }) => ({
      mode, attemptedLegCount, before, after, http,
    })),
    http: report.http, maximumObservedHttpConcurrency: maximumActiveRequests,
    temporaryDatabaseRemoved: report.temporaryDatabaseRemoved,
    setupStatus: report.setupStatus, setupError: report.setupError,
  }, null, 2));
  if (!report.passed) process.exitCode = 1;
}
