/** Product audit probes. Only disposable workspace data; no external services. */
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const evidence = dirname(fileURLToPath(import.meta.url));
const project = resolve(evidence, '../..');
const workspace = resolve(project, '../..');
const scratchRoot = resolve(workspace, '.agent_tmp/askway-product-audit');
mkdirSync(scratchRoot, { recursive: true });
const scratch = mkdtempSync(resolve(scratchRoot, 'probe-'));
Object.assign(process.env, {
  TEMP: scratch, TMP: scratch, NODE_DISABLE_COMPILE_CACHE: '1',
  DB_PATH: resolve(scratch, 'audit.db'), NODE_ENV: 'test', MAP_PROVIDER: 'local',
  AMAP_WEB_KEY: '', LLM_API_KEY: '', LLM_MODEL: '', LLM_BASE_URL: '', LLM_FALLBACK_MODELS: '',
  JWT_SECRET: 'workspace-only-disposable-product-audit-2026', LOG_LEVEL: 'silent',
});
const moduleAt = p => import(pathToFileURL(resolve(project, 'askway-server/dist', p)).href);
const record = { date: '2026-10-09', mode: 'service functions with local estimates, not browser or device', cases: [] };
const { closeDatabase } = await moduleAt('db/index.js');
try {
  const { runSeed } = await moduleAt('db/seed.js');
  const { register } = await moduleAt('modules/auth/service.js');
  const { updatePreference, confirmPreference, getPreference } = await moduleAt('modules/condition/service.js');
  const { handleMessage } = await moduleAt('modules/dialog/service.js');
  const { generateItinerary, recomputeItinerary } = await moduleAt('modules/planner/service.js');
  const { saveTrip, getTripById } = await moduleAt('modules/tripplan/service.js');
  const { listAttractions } = await moduleAt('modules/content/service.js');
  const { mapProvider } = await moduleAt('modules/map/index.js');
  runSeed();
  let sequence = 0;
  const baseline = { tripDate: '2026-10-11', departTime: '09:00', durationLimit: 360,
    origin: '海滨泳场', destination: '野狸岛', partySize: 2, budgetScope: 'PER_GROUP', budgetAmount: 200,
    walkLimit: 12000, mustVisit: ['ZS-001'], avoidVisit: [], petNeed: false, allowedModes: ['WALK', 'BIKE'] };
  async function newUser(patch = {}) {
    const id = (await register(`audit-${++sequence}`, 'audit-local-password', '隔离审计')).user.userId;
    updatePreference(id, { ...baseline, ...patch }); confirmPreference(id); return id;
  }
  for (const text of ['取消珠海渔女的必去要求', '不去珠海渔女了', '取消所有必去景点']) {
    const id = await newUser();
    const reply = await handleMessage(id, text);
    record.cases.push({ name: 'dialog-removal', text, source: reply.source,
      before: { mustVisit: ['ZS-001'], avoidVisit: [], destination: baseline.destination },
      after: { mustVisit: reply.preference.mustVisit, avoidVisit: reply.preference.avoidVisit, destination: reply.preference.destination },
      conflicts: reply.conflicts, messages: reply.messages });
  }
  const id = await newUser();
  const initial = await generateItinerary(id);
  record.cases.push({ name: 'guide-example', status: initial.status, summary: initial.summary,
    activities: initial.activities.map(a => ({ id: a.attractionId, name: a.attractionName, arrive: a.plannedArrive, leave: a.plannedLeave })),
    warnings: initial.warnings.length, uncertainties: initial.validation.uncertainties?.length,
    warningDuplicates: initial.warnings.length - new Set(initial.warnings).size });
  const removable = initial.activities.find(a => a.attractionId !== 'ZS-001' && a.attractionId !== 'ZS-005');
  if (removable) {
    const result = await recomputeItinerary(id, { addAvoid: [removable.attractionId], removeMust: [removable.attractionId] });
    record.cases.push({ name: 'remove-one-stop', removed: removable.attractionName,
      before: result.before.activities.map(a => a.attractionName), after: result.after.activities.map(a => a.attractionName),
      changes: result.changes, currentMust: getPreference(id).mustVisit });
  }
  const realRoute = mapProvider.routeTime.bind(mapProvider);
  try {
    // Controlled faster external query substitute; this is not live AMap evidence.
    mapProvider.routeTime = async (...args) => {
      const r = await realRoute(...args); return { ...r, seconds: r.seconds / 2, source: 'amap' };
    };
    const onlineId = await newUser({ durationLimit: 240 });
    const preview = await generateItinerary(onlineId);
    try {
      const saved = await saveTrip(onlineId, { activities: preview.activities, destinationLegMode: preview.legs.at(-1)?.mode });
      const detail = getTripById(onlineId, saved.versionId);
      record.cases.push({ name: 'controlled-preview-save-difference', fixture: 'half local route time, labeled amap',
        preview: preview.summary, saved: detail.version.summary, status: 'saved' });
    } catch (error) {
      record.cases.push({ name: 'controlled-preview-save-difference', fixture: 'half local route time, labeled amap',
        preview: preview.summary, status: 'save-rejected', code: error.code, message: error.message });
    }
  } finally { mapProvider.routeTime = realRoute; }
  const spots = listAttractions();
  record.seedFacts = { total: spots.length, verified: spots.filter(s => s.verifyStatus === 'VERIFIED').length,
    structuredOpenWindows: spots.filter(s => s.openInfo?.windows?.length).length,
    knownFees: spots.filter(s => s.feeInfo?.state === 'KNOWN').length,
    knownPetPolicy: spots.filter(s => s.petPolicy !== 'UNKNOWN').length,
    traceableUrls: spots.filter(s => s.sourceRefs?.some(r => /^https?:\/\//.test(r))).length };
} catch (error) {
  record.error = error.stack;
  process.exitCode = 1;
} finally {
  closeDatabase();
  if (!scratch.startsWith(scratchRoot + sep)) throw new Error('Cleanup must stay inside workspace scratch root');
  rmSync(scratch, { recursive: true, force: true });
  record.temporaryDatabaseRemoved = true;
  writeFileSync(resolve(evidence, 'behavior-evidence.json'), JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(record, null, 2));
}
