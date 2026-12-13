/** Executes real AppContext callbacks and TSX with the existing in-memory harness; no browser or supplier calls. */
const assert = require('node:assert/strict');
const { createHarness, deferred } = require('./state-regressions.cjs');
const { harness, all, nodes, texts } = require('./ui-regressions.cjs');
const clone = value => JSON.parse(JSON.stringify(value));
const button = (tree, label) => all(tree, 'Button').find(node => texts(node) === label);
const origin = { stopId: 'anchor-origin', role: 'ORIGIN', name: '合成起点', coord: { lat: 22.2, lng: 113.3 }, system: 'GCJ02', source: 'USER_TEXT', verified: false, stayMinutes: 0 };
const destination = { ...origin, stopId: 'anchor-destination', role: 'DESTINATION', name: '合成终点', coord: { lat: 22.3, lng: 113.4 } };
function suggestionSet(count = 3, patch = {}) {
  return { suggestionSetId: 'synthetic-set', conditionKey: 'synthetic-condition', basePlanKey: 'synthetic-plan', expiresAt: new Date(Date.now() + 600000).toISOString(), complete: true, reasons: count ? [] : ['NO_CANDIDATE'], coarseCandidates: count, attemptedTrials: count,
    items: Array.from({ length: count }, (_, i) => ({ suggestionId: `suggestion-${i + 1}`, stop: { ...origin, role: 'WAYPOINT', stopId: `accepted-${i + 1}`, name: `合成建议${i + 1}`, coord: { lat: 22.22 + i * .01, lng: 113.32 + i * .01 }, source: 'LIBRARY', attractionId: `owned-${i + 1}` }, afterStopId: origin.stopId, beforeStopId: destination.stopId, stageIndex: 0, reason: '顺路', deltaMinutes: [-2, 5, 9][i], estimated: i !== 1, warnings: i === 0 ? ['费用资料未知'] : [] })), ...patch };
}
async function setup(mode = 'AUTO') {
  const h = createHarness();
  let view = { preference: { prefId: 'pref-A', userId: 'A', status: 'CONFIRMED', updatedAt: '2026-11-09T01:00:00Z', fieldStates: {}, routeStops: clone([origin, destination]), waypointMode: mode, origin: origin.name, destination: destination.name, mustVisit: [], avoidVisit: [] }, missing: [], conflicts: [] };
  Object.assign(h.plan, { routeStops: clone([origin, destination]), waypointMode: mode, origin, destination, activities: [], summary: { totalMinutes: 45, totalFee: 0, feeComplete: false, walkMeters: 1500, walkComplete: true, spotCount: 0, travelModes: ['WALK'] }, legs: [{ seq: 1, stageIndex: 0, from: origin, to: destination, fromStopId: origin.stopId, toStopId: destination.stopId, mode: 'WALK', seconds: 2700, meters: 1500, source: 'estimate', plannedDepart: '2026-11-09T01:00:00Z', plannedArrive: '2026-11-09T01:45:00Z' }], validation: { passed: true, violations: [] } });
  h.api.getCondition = async () => view;
  h.api.patchCondition = async patch => { view = { ...view, preference: { ...view.preference, ...patch, status: 'DRAFT', updatedAt: '2026-11-09T01:01:00Z' } }; return view; };
  h.api.queryWaypointSuggestions = async () => suggestionSet();
  await h.login(); await h.render().generate();
  return { ...h, view: () => view, setView: next => { view = next; } };
}
function requireQuery(h) { assert.equal(typeof h.render().queryWaypointSuggestions, 'function', 'AppContext must expose an independent suggestion query'); }
async function load(h) { requireQuery(h); assert.equal(await h.render().queryWaypointSuggestions(), true); return h.render().waypointSuggestions.result; }
function wirePreview(h, suggestionId = 'suggestion-1') {
  const item = suggestionSet().items.find(item => item.suggestionId === suggestionId);
  const afterPreference = { ...h.view().preference, routeStops: [origin, item.stop, destination], updatedAt: '2026-11-09T01:02:00Z' };
  const after = { ...h.plan, routeStops: afterPreference.routeStops, summary: { ...h.plan.summary, totalMinutes: 43 }, planReceipt: undefined };
  const result = { before: h.plan, after, beforePreference: h.view().preference, afterPreference, changes: ['加入合成建议1', '替换可选活动'], proposalToken: 'synthetic-proposal' };
  h.api.recomputeItinerary = async () => result;
  h.api.adoptAdjustment = async token => { assert.equal(token, 'synthetic-proposal'); h.setView({ ...h.view(), preference: afterPreference }); return { after, afterPreference, planReceipt: 'formal-adopted-receipt', undoToken: 'formal-undo' }; };
  return result;
}
const cases = [
  ['a null mode is rejected by the route editor and cannot silently apply MANUAL', async () => {
    let writes = 0; const h = harness('src/features/condition/RouteStopEditor.tsx');
    const props = { preference: { prefId: 'p', routeStops: [origin, destination], waypointMode: null }, attractions: [], busy: false, onApply: async () => { writes++; return true; }, onClose() {} };
    const tree = h.render(props); assert.match(texts(tree), /未知途经模式/); assert.equal(button(tree, '应用路线点').props.disabled, true); await button(tree, '应用路线点').props.onClick(); assert.equal(writes, 0);
  }],
  ['a null current mode blocks direct route editing rather than retaining a malformed preference', async () => {
    const h = await setup(null); let fields = 0, patches = 0; h.api.editDialogField = async () => { fields++; }; h.api.patchCondition = async () => { patches++; };
    assert.equal(await h.render().saveRouteStops([origin, destination], 'MANUAL'), false); assert.equal(fields, 0); assert.equal(patches, 0);
  }],
  ...['UNKNOWN', '', null].map(mode => ['legacy library endpoints reject invalid waypoint mode ' + String(mode), () => {
    const guard = harness('src/utils/tripSave.ts').exports.tripSaveBlockReason;
    assert.match(guard({ origin: { ...origin, attractionId: 'owned-origin' }, destination: { ...destination, attractionId: 'owned-destination' }, waypointMode: mode }), /未知途经模式/);
  }]),
  ['legacy library endpoints keep absent-mode compatibility and all three explicit valid modes', () => {
    const guard = harness('src/utils/tripSave.ts').exports.tripSaveBlockReason, legacy = { origin: { ...origin, attractionId: 'owned-origin' }, destination: { ...destination, attractionId: 'owned-destination' } };
    assert.equal(guard(legacy), null); for (const mode of ['MANUAL', 'AUTO', 'MIXED']) assert.equal(guard({ ...legacy, waypointMode: mode }), null);
    assert.match(guard({ ...legacy, origin }), /不在自有景点库/);
  }],
  ['a previously rendered ignore callback cannot discard an uncertain adoption', async () => {
    const h = await setup(); await load(h); wirePreview(h); await h.render().previewWaypointSuggestion('suggestion-1'); const oldIgnore = h.render().ignoreWaypointSuggestions;
    h.api.adoptAdjustment = async () => { throw new Error('synthetic transport loss'); }; await h.render().adoptAdjustment();
    assert.equal(oldIgnore(), false); assert.ok(h.render().adjustmentPreview); assert.ok(h.render().waypointSuggestions.result);
  }],
  ['the suggestion comparison exposes an accessible ignore action that clears only the side channel', () => {
    let ignored = 0; const plan = { routeStops: [origin, destination], status: 'OK', activities: [], legs: [], summary: {}, validation: { passed: true }, warnings: [], adjustments: [], planReceipt: 'signed' };
    const app = { token: 'A', condition: { preference: { status: 'CONFIRMED' } }, attractions: [], itinerary: plan, busy: false, waypointSuggestionPreview: true,
      adjustmentPreview: { before: plan, after: plan, changes: [], proposalToken: 'proposal' }, ignoreWaypointSuggestions: () => { ignored++; }, routeGeometryForTest: { legs: [], running: false, changedLegSeqs: [], routeSelections: [] } };
    const tree = harness('src/features/itinerary/ItineraryPanel.tsx', app).render(); const ignore = button(tree, '忽略本次建议'); assert.ok(ignore, 'comparison needs an ignore control inside its modal'); ignore.props.onClick(); assert.equal(ignored, 1);
  }],
  ['unchanged mode preserves G2 one-field application and does not issue a second mode PATCH', async () => {
    const h = await setup('MANUAL'); let fields = 0, patches = 0;
    h.api.editDialogField = async (field, value) => { fields++; assert.equal(field, 'routeStops'); return { ...h.view(), preference: { ...h.view().preference, routeStops: value, status: 'DRAFT' }, messages: [] }; };
    h.api.patchCondition = async () => { patches++; };
    assert.equal(await h.render().saveRouteStops([origin, destination], 'MANUAL'), true); assert.equal(fields, 1); assert.equal(patches, 0);
  }],
  ['recommendation projection drops transport bulk and supplier-like fields from memory', async () => {
    const h = await setup(); const response = suggestionSet(1), sentinel = 'G4_EPHEMERAL_BULK_SENTINEL'; response.extra = sentinel; response.items[0].raw = { bulk: sentinel.repeat(10000) }; response.items[0].stop.raw = sentinel;
    h.api.queryWaypointSuggestions = async () => response; const result = await load(h); assert.equal(result.items.length, 1); assert.doesNotMatch(JSON.stringify(h.render().waypointSuggestions), /G4_EPHEMERAL_BULK_SENTINEL|raw|extra/);
  }],
  ['malformed counts or duplicate identities never become adoptable suggestions', async () => {
    for (const mutation of ['count', 'duplicate', 'foreign-source', 'invalid-coordinate']) {
      const h = await setup(); const response = suggestionSet(2);
      if (mutation === 'count') response.attemptedTrials = 4;
      if (mutation === 'duplicate') response.items[1].suggestionId = response.items[0].suggestionId;
      if (mutation === 'foreign-source') response.items[0].stop.source = 'POI_SEARCH';
      if (mutation === 'invalid-coordinate') response.items[0].stop.coord.lat = 91;
      h.api.queryWaypointSuggestions = async () => response; assert.equal(await h.render().queryWaypointSuggestions(), false); assert.equal(h.render().waypointSuggestions.result, null);
    }
  }],
  ['a fresh explicit request after ignore wins over a still-returning older generation', async () => {
    const h = await setup(), old = deferred(), current = deferred(); let calls = 0; h.api.queryWaypointSuggestions = () => ++calls === 1 ? old.promise : current.promise;
    const one = h.render().queryWaypointSuggestions(); await Promise.resolve(); h.render().ignoreWaypointSuggestions(); const two = h.render().queryWaypointSuggestions(); await Promise.resolve();
    current.resolve(suggestionSet(1, { suggestionSetId: 'current-generation' })); assert.equal(await two, true); old.resolve(suggestionSet()); assert.equal(await one, false); assert.equal(h.render().waypointSuggestions.result.suggestionSetId, 'current-generation');
  }],
  ['MANUAL never queries and leaves the signed route unchanged', async () => {
    const h = await setup('MANUAL'); requireQuery(h); let calls = 0; h.api.queryWaypointSuggestions = async () => { calls++; return suggestionSet(); };
    const before = JSON.stringify([h.render().condition, h.render().itinerary, h.render().planDirty]);
    assert.equal(await h.render().queryWaypointSuggestions(), false); assert.equal(calls, 0); assert.equal(JSON.stringify([h.render().condition, h.render().itinerary, h.render().planDirty]), before);
  }],
  ['AUTO query is independent of the save busy gate and sends only the signed baseline', async () => {
    const h = await setup(); requireQuery(h); const response = deferred(); let payload, signal;
    h.api.queryWaypointSuggestions = (body, options) => { payload = body; signal = options.signal; return response.promise; };
    const before = JSON.stringify([h.render().condition, h.render().itinerary]);
    const pending = h.render().queryWaypointSuggestions(); assert.equal(h.render().busy, false); assert.equal(h.render().waypointSuggestions.status, 'LOADING');
    await Promise.resolve(); assert.deepEqual(clone(payload), { basePlanReceipt: 'signed-plan-1' }); assert.ok(signal instanceof AbortSignal);
    let saved; h.api.saveTrip = async body => { saved = body; return { status: 'SAVED', versionId: 'v1', versionNo: 1, created: true }; };
    assert.equal((await h.render().persistTrip()).versionNo, 1); assert.deepEqual(clone(saved), { planReceipt: 'signed-plan-1' });
    response.resolve(suggestionSet()); assert.equal(await pending, true); assert.equal(h.render().waypointSuggestions.result.items.length, 3); assert.equal(JSON.stringify([h.render().condition, h.render().itinerary]), before);
  }],
  ['duplicate clicks coalesce one suggestion request', async () => {
    const h = await setup('MIXED'); requireQuery(h); const response = deferred(); let calls = 0;
    h.api.queryWaypointSuggestions = () => { calls++; return response.promise; };
    const one = h.render().queryWaypointSuggestions(), two = h.render().queryWaypointSuggestions(); await Promise.resolve(); assert.equal(calls, 1);
    response.resolve(suggestionSet()); assert.equal(await one, true); assert.equal(await two, true);
  }],
  ['ignoring aborts an in-flight query and a late response cannot revive suggestions', async () => {
    const h = await setup(); requireQuery(h); const response = deferred(); let signal;
    h.api.queryWaypointSuggestions = (_body, options) => { signal = options.signal; return response.promise; };
    const before = JSON.stringify([h.render().condition, h.render().itinerary, h.render().savedReceipt, h.render().planDirty]);
    const pending = h.render().queryWaypointSuggestions(); await Promise.resolve(); assert.equal(h.render().ignoreWaypointSuggestions(), true); assert.equal(signal.aborted, true);
    response.resolve(suggestionSet()); assert.equal(await pending, false); assert.equal(h.render().waypointSuggestions.result, null);
    assert.equal(JSON.stringify([h.render().condition, h.render().itinerary, h.render().savedReceipt, h.render().planDirty]), before);
  }],
  ['a mode edit invalidates old results before the condition mutation returns', async () => {
    const h = await setup(); requireQuery(h); const response = deferred(), mutation = deferred();
    h.api.queryWaypointSuggestions = () => response.promise; h.api.editDialogField = () => mutation.promise;
    const pending = h.render().queryWaypointSuggestions(); const editing = h.render().saveField('waypointMode', 'MANUAL');
    response.resolve(suggestionSet()); assert.equal(await pending, false); assert.equal(h.render().waypointSuggestions.result, null);
    mutation.resolve({ ...h.view(), preference: { ...h.view().preference, waypointMode: 'MANUAL', status: 'DRAFT' }, messages: [] }); await editing;
  }],
  ['switching accounts fences the previous owner and preserves the new owner result', async () => {
    const h = await setup(); requireQuery(h); const old = deferred(); h.api.queryWaypointSuggestions = () => old.promise; const pending = h.render().queryWaypointSuggestions();
    h.render().logout(); h.setView({ ...h.view(), preference: { ...h.view().preference, prefId: 'pref-B', userId: 'B' } }); await h.login('B'); await h.render().generate();
    h.api.queryWaypointSuggestions = async () => suggestionSet(1, { suggestionSetId: 'new-owner-set' }); await load(h);
    old.resolve(suggestionSet()); assert.equal(await pending, false); assert.equal(h.render().waypointSuggestions.result.suggestionSetId, 'new-owner-set');
  }],
  ['a regenerated baseline fences a previous request even when conditions are the same', async () => {
    const h = await setup(); requireQuery(h); const response = deferred(); h.api.queryWaypointSuggestions = () => response.promise;
    const pending = h.render().queryWaypointSuggestions(); h.api.generateItinerary = async () => ({ ...h.plan, planReceipt: 'new-baseline-receipt' }); await h.render().generate();
    response.resolve(suggestionSet()); assert.equal(await pending, false); assert.equal(h.render().waypointSuggestions.result, null); assert.equal(h.render().itinerary.planReceipt, 'new-baseline-receipt');
  }],
  ['returning to the page does not automatically recover an ignored list', async () => {
    const h = await setup(); await load(h); let calls = 0; h.api.queryWaypointSuggestions = async () => { calls++; return suggestionSet(); };
    h.render().ignoreWaypointSuggestions(); for (let i = 0; i < 5; i++) h.render(); assert.equal(calls, 0); assert.equal(h.render().waypointSuggestions.result, null);
    await load(h); assert.equal(calls, 1);
  }],
  ['preview sends suggestion identities only and does not write the condition or active route', async () => {
    const h = await setup(); await load(h); const result = wirePreview(h); let submitted;
    h.api.recomputeItinerary = async body => { submitted = body; return result; }; const before = JSON.stringify([h.render().condition, h.render().itinerary, h.render().savedReceipt, h.render().planDirty]);
    assert.equal(await h.render().previewWaypointSuggestion('suggestion-1'), true);
    assert.deepEqual(clone(submitted), { waypointSuggestion: { suggestionSetId: 'synthetic-set', suggestionId: 'suggestion-1' }, basePlanReceipt: 'signed-plan-1' });
    assert.equal(JSON.stringify([h.render().condition, h.render().itinerary, h.render().savedReceipt, h.render().planDirty]), before); assert.equal(h.render().adjustmentPreview, result);
  }],
  ['removing a previewed item clears its comparison while preserving other suggestions and the baseline', async () => {
    const h = await setup(); await load(h); wirePreview(h); await h.render().previewWaypointSuggestion('suggestion-1'); const before = JSON.stringify([h.render().condition, h.render().itinerary, h.render().planDirty]);
    assert.equal(h.render().removeWaypointSuggestion('suggestion-1'), true); assert.equal(h.render().adjustmentPreview, null);
    assert.deepEqual(Array.from(h.render().waypointSuggestions.result.items, i => i.suggestionId), ['suggestion-2', 'suggestion-3']); assert.equal(JSON.stringify([h.render().condition, h.render().itinerary, h.render().planDirty]), before);
  }],
  ['removing a different item retains the selected comparison', async () => {
    const h = await setup(); await load(h); wirePreview(h); await h.render().previewWaypointSuggestion('suggestion-1'); const preview = h.render().adjustmentPreview;
    h.render().removeWaypointSuggestion('suggestion-3'); assert.equal(h.render().adjustmentPreview, preview);
  }],
  ['ignore fences a slow suggestion comparison without changing the main plan', async () => {
    const h = await setup(); await load(h); const result = wirePreview(h), response = deferred(); h.api.recomputeItinerary = () => response.promise;
    const previewing = h.render().previewWaypointSuggestion('suggestion-1'); assert.equal(h.render().ignoreWaypointSuggestions(), true);
    response.resolve(result); assert.equal(await previewing, false); assert.equal(h.render().adjustmentPreview, null); assert.equal(h.render().itinerary, h.plan);
  }],
  ['ignore aborts the actual suggestion preview and releases only its busy request before a late reply', async () => {
    const h = await setup(); await load(h); const result = wirePreview(h), response = deferred(); let signal;
    h.api.recomputeItinerary = (_body, options) => { signal = options?.signal; return response.promise; };
    const previewing = h.render().previewWaypointSuggestion('suggestion-1'); assert.equal(h.render().busy, true); h.render().ignoreWaypointSuggestions();
    assert.equal(signal?.aborted, true, 'ignoring must abort the actual preview HTTP signal');
    let timer; const outcome = await Promise.race([previewing, new Promise(resolve => { timer = setTimeout(() => resolve('still-busy'), 1000); })]); clearTimeout(timer);
    assert.equal(outcome, false); assert.equal(h.render().busy, false); response.resolve(result); await Promise.resolve(); assert.equal(h.render().adjustmentPreview, null); assert.equal(h.render().itinerary, h.plan);
  }],
  ['removing the pending comparison item aborts its HTTP signal and does not release a concurrent condition read', async () => {
    const h = await setup(); await load(h); const preview = deferred(), read = deferred(); let signal;
    h.api.recomputeItinerary = (_body, options) => { signal = options?.signal; return preview.promise; }; const previewing = h.render().previewWaypointSuggestion('suggestion-1');
    h.api.getCondition = () => read.promise; const reading = h.render().refreshCondition(); h.render().removeWaypointSuggestion('suggestion-1'); assert.equal(signal?.aborted, true);
    assert.equal(await previewing, false); assert.equal(h.render().busy, true); read.resolve(h.view()); assert.equal(await reading, true); assert.equal(h.render().busy, false);
  }],
  ['expired suggestions cannot produce a proposal', async () => {
    const h = await setup(); requireQuery(h); h.api.queryWaypointSuggestions = async () => suggestionSet(1, { expiresAt: '2000-01-01T00:00:00Z' });
    assert.equal(await h.render().queryWaypointSuggestions(), false); assert.equal(h.render().waypointSuggestions.result, null);
    let calls = 0; h.api.recomputeItinerary = async () => { calls++; }; assert.equal(await h.render().previewWaypointSuggestion('suggestion-1'), false); assert.equal(calls, 0);
  }],
  ['adoption merges duplicate clicks and rejects ignore while the mutation is pending', async () => {
    const h = await setup(); await load(h); const result = wirePreview(h), response = deferred(); let calls = 0;
    await h.render().previewWaypointSuggestion('suggestion-1'); h.api.adoptAdjustment = () => { calls++; return response.promise; };
    const adopting = h.render().adoptAdjustment(); assert.equal(await h.render().adoptAdjustment(), false); assert.equal(h.render().ignoreWaypointSuggestions(), false); assert.equal(h.render().removeWaypointSuggestion('suggestion-1'), false); assert.equal(calls, 1);
    response.resolve({ after: result.after, afterPreference: result.afterPreference, planReceipt: 'formal-adopted-receipt', undoToken: 'formal-undo' }); assert.equal(await adopting, true); assert.equal(h.render().waypointSuggestions.result, null);
  }],
  ['lost adoption response retains its proposal and can replay the same token after the server has committed', async () => {
    const h = await setup('MIXED'); await load(h); const result = wirePreview(h); await h.render().previewWaypointSuggestion('suggestion-1'); const tokens = [];
    h.api.adoptAdjustment = async token => { tokens.push(token); h.setView({ ...h.view(), preference: result.afterPreference }); if (tokens.length === 1) throw new Error('synthetic transport loss'); return { after: result.after, afterPreference: result.afterPreference, planReceipt: 'formal-adopted-receipt', undoToken: 'formal-undo' }; };
    assert.equal(await h.render().adoptAdjustment(), false); assert.equal(h.render().adoptionUncertain, true); assert.equal(h.render().adjustmentPreview.proposalToken, 'synthetic-proposal'); assert.equal(h.render().ignoreWaypointSuggestions(), false); h.render().discardAdjustment(); assert.ok(h.render().adjustmentPreview);
    assert.equal(await h.render().adoptAdjustment(), true); assert.deepEqual(tokens, ['synthetic-proposal', 'synthetic-proposal']); assert.equal(h.render().itinerary.waypointMode, 'MIXED'); assert.equal(h.render().itinerary.routeStops[1].stopId, 'accepted-1'); assert.equal(h.render().waypointSuggestions.result, null);
  }],
  ['a rejected adoption keeps the baseline and may safely discard its uncommitted suggestion', async () => {
    const h = await setup(); await load(h); wirePreview(h); await h.render().previewWaypointSuggestion('suggestion-1'); h.api.adoptAdjustment = async () => { throw new h.client.ApiError(4001, '建议已失效，请重新查看'); };
    assert.equal(await h.render().adoptAdjustment(), false); assert.equal(h.render().adoptionUncertain, false); assert.equal(h.render().itinerary, h.plan); assert.equal(h.render().condition.preference.routeStops.length, 2); assert.equal(h.render().ignoreWaypointSuggestions(), true);
  }],
  ['a condition mutation during adoption prevents the old response overwriting new conditions', async () => {
    const h = await setup(); await load(h); const result = wirePreview(h), response = deferred(); await h.render().previewWaypointSuggestion('suggestion-1'); h.api.adoptAdjustment = () => response.promise;
    const adopting = h.render().adoptAdjustment(); h.api.editDialogField = async () => ({ ...h.view(), preference: { ...h.view().preference, partySize: 4, status: 'DRAFT' }, messages: [] }); await h.render().saveField('partySize', 4);
    response.resolve({ after: result.after, afterPreference: result.afterPreference, planReceipt: 'old-adopted', undoToken: 'old-undo' }); assert.equal(await adopting, false); assert.equal(h.render().condition.preference.partySize, 4); assert.equal(h.render().itinerary, null); assert.equal(h.render().waypointSuggestions.result, null);
  }],
  ['undo restores accepted facts and save sends only the formal receipt', async () => {
    const h = await setup(); await load(h); const result = wirePreview(h), baseline = h.view().preference; await h.render().previewWaypointSuggestion('suggestion-1'); await h.render().adoptAdjustment(); let saved;
    h.api.saveTrip = async body => { saved = body; return { status: 'SAVED', versionId: 'v1', versionNo: 1, created: true }; }; await h.render().persistTrip(); assert.equal(saved.planReceipt, 'formal-adopted-receipt'); assert.doesNotMatch(JSON.stringify(saved), /suggestion|reason|coord/);
    h.api.undoRecompute = async body => { assert.equal(body.undoToken, 'formal-undo'); return { before: result.after, after: h.plan, afterPreference: baseline, changes: ['撤销建议'], planReceipt: 'formal-restored-receipt' }; };
    assert.equal(await h.render().undoRecompute(), true); assert.deepEqual(Array.from(h.render().condition.preference.routeStops, s => s.stopId), ['anchor-origin', 'anchor-destination']); assert.equal(h.render().waypointSuggestions.result, null);
  }],
  ['mode and route stops commit together in one PATCH and retain failed drafts', async () => {
    const h = await setup(); assert.equal(typeof h.render().saveRouteStops, 'function', 'mode and stops need one condition transaction'); let patches = [];
    h.api.patchCondition = async patch => { patches.push(clone(patch)); return { ...h.view(), preference: { ...h.view().preference, ...patch, status: 'DRAFT' } }; };
    assert.equal(await h.render().saveRouteStops(clone([origin, destination]), 'MIXED'), true); assert.equal(patches.length, 1); assert.deepEqual(patches[0], { routeStops: [origin, destination], waypointMode: 'MIXED' }); assert.equal(h.render().condition.preference.waypointMode, 'MIXED'); assert.equal(h.render().itinerary, null);
  }],
  ['the existing editor offers three modes without deleting or reordering locked anchors', async () => {
    const preference = { prefId: 'p', routeStops: clone([origin, { ...origin, stopId: 'manual-waypoint', role: 'WAYPOINT', name: '用户锚点', coord: { lat: 22.24, lng: 113.34 } }, destination]), waypointMode: 'MANUAL' };
    const h = harness('src/features/condition/RouteStopEditor.tsx'); let applied;
    const props = { preference, attractions: [], busy: false, onApply: async (stops, mode) => { applied = { stops, mode }; return false; }, onClose() {} };
    let tree = h.render(props); const select = all(tree, 'TextField').find(n => n.props.label === '途经模式'); assert.ok(select, 'editor must expose a mode selector');
    assert.deepEqual(all(select, 'option').map(n => n.props.value), ['MANUAL', 'AUTO', 'MIXED']); select.props.onChange({ target: { value: 'MIXED' } });
    await button(h.render(props), '应用路线点').props.onClick(); assert.equal(applied.mode, 'MIXED'); assert.deepEqual(Array.from(applied.stops, s => s.stopId), ['anchor-origin', 'manual-waypoint', 'anchor-destination']); assert.equal(all(h.render(props), 'TextField').find(n => n.props.label === '途经模式').props.value, 'MIXED');
  }],
  ['unknown modes cannot be silently converted or applied by the editor', async () => {
    const h = harness('src/features/condition/RouteStopEditor.tsx'); let calls = 0;
    const props = { preference: { prefId: 'p', routeStops: clone([origin, destination]), waypointMode: 'FUTURE' }, attractions: [], busy: false, onApply: async () => { calls++; return true; }, onClose() {} };
    const tree = h.render(props); assert.match(texts(tree), /未知途经模式/); assert.equal(button(tree, '应用路线点').props.disabled, true); await button(tree, '应用路线点').props.onClick(); assert.equal(calls, 0);
  }],
  ['ConditionCard routes editor stops and mode through the atomic condition action', async () => {
    let applied; const preference = { prefId: 'p', userId: 'A', status: 'DRAFT', fieldStates: {}, routeStops: [origin, destination], waypointMode: 'AUTO', mustVisit: [], avoidVisit: [] };
    const app = { token: 'A', condition: { preference, missing: [], conflicts: [] }, attractions: [], attractionName: id => id, busy: false, saveRouteStops: async (stops, mode) => { applied = { stops, mode }; return true; } };
    const h = harness('src/features/condition/ConditionCard.tsx', app); button(h.render(), '设置路线点').props.onClick(); const editor = nodes(h.render()).find(n => n.type?.name === 'RouteStopEditor'); assert.ok(editor); await editor.props.onApply([origin, destination], 'MIXED'); assert.equal(applied.mode, 'MIXED');
  }],
  ['planning page exposes suggestions alongside the current itinerary', () => {
    const tree = harness('src/features/plan/PlanPage.tsx', { itinerary: { planReceipt: 'signed' } }).render(); assert.ok(nodes(tree).find(n => n.type?.name === 'WaypointSuggestionPanel'), 'PlanPage must include the recommendation panel');
  }],
  ['recommendation cards explain interval, trial time changes and uncertainty without drawing routes', () => {
    const page = harness('src/features/plan/PlanPage.tsx', { itinerary: { planReceipt: 'signed' } }); const entry = nodes(page.render()).find(n => n.type?.name === 'WaypointSuggestionPanel'); assert.ok(entry, 'recommendation panel is missing');
    const app = { token: 'A', condition: { preference: { status: 'CONFIRMED', waypointMode: 'MIXED' } }, itinerary: { routeStops: [origin, destination], planReceipt: 'signed', validation: { passed: true } }, waypointSuggestions: { status: 'READY', result: suggestionSet(), error: null } };
    const panel = harness('src/features/plan/WaypointSuggestionPanel.tsx', app).render(); assert.match(texts(panel), /合成起点.*合成终点/); assert.match(texts(panel), /顺路/); assert.match(texts(panel), /减少 2 分钟/); assert.match(texts(panel), /增加 5 分钟/); assert.match(texts(panel), /估算|未知/); assert.equal(nodes(panel).some(n => n.type?.name === 'MapView'), false);
    assert.equal(nodes(panel).filter(n => n.props?.['data-waypoint-suggestion']).length, 3); for (const control of all(panel, 'Button')) assert.ok(control.props.sx.minHeight >= 48);
  }],
  ['zero and partial suggestion outcomes explain the actual bounded-query reason', () => {
    const page = harness('src/features/plan/PlanPage.tsx'); assert.ok(nodes(page.render()).find(n => n.type?.name === 'WaypointSuggestionPanel'), 'recommendation panel is missing');
    const app = { token: 'A', condition: { preference: { status: 'CONFIRMED', waypointMode: 'AUTO' } }, itinerary: { routeStops: [origin, destination], planReceipt: 'signed', validation: { passed: true } }, waypointSuggestions: { status: 'READY', result: suggestionSet(0, { complete: false, reasons: ['TIMEOUT'] }), error: null } };
    assert.match(texts(harness('src/features/plan/WaypointSuggestionPanel.tsx', app).render()), /暂无.*建议/); assert.match(texts(harness('src/features/plan/WaypointSuggestionPanel.tsx', app).render()), /超时|未完成/);
  }],
];
module.exports = { suggestionSet, setup };
if (require.main === module) (async () => { let failed = 0; for (const [name, test] of cases) { try { await test(); process.stdout.write(`PASS ${name}\n`); } catch (error) { failed++; process.stdout.write(`FAIL ${name}: ${error.message}\n`); } } process.stdout.write(`${cases.length - failed}/${cases.length} passed\n`); process.exitCode = failed ? 1 : 0; })();
