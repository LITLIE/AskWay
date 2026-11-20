/** Replay the two archived G3 17-check adapters, preserving their original business assertions. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, lstatSync } from 'node:fs';
import { resolve, dirname, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { guardBrowserPath, resolveBrowserEvidence } from './verify-waypoint-reminders-browser.mjs';

const self = fileURLToPath(import.meta.url), dev = resolve(dirname(self), '..'), project = resolve(dev, '..'), workspace = resolve(project, '..');
const hash = value => createHash('sha256').update(value).digest('hex');
const archives = {
  g3: { path: resolve(workspace, '.agent_tmp/askway-g3/browser-version-intent/launch.mjs'), sha256: 'b1bea5f08d9b2d9c6bd0c59338936f15230ea8044d381dbe599b25459cba1d07', ledger: 'version-intent-g3-001' },
  g3real: { path: resolve(workspace, '.agent_tmp/askway-g3/browser-official-visual-resume-002/launch.mjs'), sha256: '3bebf44e2d1c9f12c46e10b4d3c00db020729959f13ee5527283f4bf80134fd1', ledger: 'official-sdk-visual-resume-002/attempt-003' },
};
const original = resolve(dev, 'scripts/verify-along-route-poi-browser.mjs');
const originalHash = '4bc104999a26e251b44b4f63f79c3f80ed1cf99b50e33b967d1c00677c5d5f1f';
const child = process.argv[2] === '--child', suite = process.argv[child ? 3 : 2] ?? 'both', runName = process.argv[child ? 4 : 3] ?? 'regression-g3-full-001';
assert.ok(suite === 'both' || Object.hasOwn(archives, suite)); assert.match(runName, /^regression-g3-full-[0-9]{3}$/);
const root = guardBrowserPath(resolve(dev, 'docs/waypoint-reminders-2026-11-09/browser', runName), dev);
const runScratch = (name, leaf) => guardBrowserPath(resolve(workspace, '.agent_tmp/askway-g4/browser-regression', runName, name, leaf), workspace);
function frozenHashes() {
  const files = [];
  const collect = directory => { for (const entry of readdirSync(directory)) { const path = resolve(directory, entry), info = lstatSync(path); assert.ok(!info.isSymbolicLink(), 'Frozen source links are forbidden'); if (info.isDirectory()) collect(path); else if (info.isFile()) files.push(path); } };
  collect(resolve(dev, 'askway-web/src')); collect(resolve(dev, 'askway-server/dist'));
  files.push(self, original, archives.g3.path, archives.g3real.path, resolve(dev, 'scripts/verify-waypoint-reminders-browser.mjs'));
  return Object.fromEntries(files.sort().map(path => [relative(workspace, path).split(sep).join('/'), hash(readFileSync(path))]));
}
const writeNew = (path, value) => { guardBrowserPath(path, dev); assert.ok(!existsSync(path), 'Never overwrite prior evidence'); writeFileSync(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' }); };

if (child) {
  const archive = archives[suite], evidence = guardBrowserPath(resolve(root, suite), dev), launcher = runScratch(suite, 'launcher'), runtime = runScratch(suite, 'runtime');
  const source = readFileSync(original, 'utf8'), raw = readFileSync(archive.path, 'utf8');
  assert.equal(hash(source), originalHash, 'The original 11-check source must match the archived source');
  assert.equal(hash(raw), archive.sha256, 'The archived full-check launcher must match its delivery ledger');
  const metaBinding = 'fileURLToPath(import.meta.url)'; assert.equal(raw.split(metaBinding).length, 2);
  let adapted = raw.replace(metaBinding, 'fileURLToPath(' + JSON.stringify(pathToFileURL(archive.path).href) + ')');
  const line = adapted.split(/\r?\n/).find(value => value.startsWith('const sourcePath=resolve(dev,cfg[suite].script),evidence='));
  assert.ok(line); assert.equal(adapted.split(line).length, 2);
  adapted = adapted.replace(line, `const sourcePath=resolve(dev,cfg[suite].script),evidence=${JSON.stringify(evidence)},tmp=${JSON.stringify(launcher)};assert.ok(evidence.startsWith(dev+sep));assert.ok(tmp.startsWith(ws+sep));`);
  const binding = "let adapted=source.replaceAll('import.meta.url',JSON.stringify(pathToFileURL(sourcePath).href));";
  assert.equal(adapted.split(binding).length, 2);
  const guard = "resolve(project,'docs/along-route-poi-2026-11-06/browser')";
  let additions = `\n const oldEvidenceGuard=${JSON.stringify(guard)};assert.equal(adapted.split(oldEvidenceGuard).length,2);adapted=adapted.replace(oldEvidenceGuard,"resolve(project,'docs/waypoint-reminders-2026-11-09/browser')");`;
  if (suite === 'g3') additions += `\n const oldRuntime="const parent=resolve(workspace,'.agent_tmp/askway-g3/browser');";assert.equal(adapted.split(oldRuntime).length,2);adapted=adapted.replace(oldRuntime,${JSON.stringify('const parent=' + JSON.stringify(runtime) + ';')});`;
  else {
    const previous = JSON.stringify("const parent=resolve(workspace,'.agent_tmp/askway-g3/browser-official-visual-resume-002/runtime');");
    assert.equal(adapted.split(previous).length, 2); adapted = adapted.replace(previous, JSON.stringify('const parent=' + JSON.stringify(runtime) + ';'));
  }
  adapted = adapted.replace(binding, binding + additions);
  const syntax = spawnSync(process.execPath, ['--check', '--input-type=module'], { input: adapted, env: process.env, encoding: 'utf8', windowsHide: true });
  assert.equal(syntax.status, 0, 'The directory-only adapter must pass syntax verification');
  writeNew(resolve(evidence, 'replay-adapter.json'), { archive: relative(workspace, archive.path).split(sep).join('/'), archivedLauncherSha256: archive.sha256, originalVerifierSha256: originalHash, replayLauncherSha256: hash(adapted),
    originalAssertionBlocksPreserved: true, originalCoreChecks: 11, originalIntentChecks: 6, expectedChecks: 17, adaptations: ['fresh G4 evidence root and strict output guard', 'fresh workspace G4 runtime/profile/cache root', 'original archived import URL binding'], softwareWebGl: suite === 'g3real', originalFilesModified: false });
  process.argv = [process.execPath, archive.path, '--child', suite, '001'];
  await import('data:text/javascript;base64,' + Buffer.from(adapted).toString('base64'));
} else {
  const requested = suite === 'both' ? ['g3', 'g3real'] : [suite], runs = [];
  for (const name of requested) {
    const evidence = resolveBrowserEvidence('docs/waypoint-reminders-2026-11-09/browser/' + runName + '/' + name);
    const launcher = runScratch(name, 'launcher'), runtime = runScratch(name, 'runtime');
    assert.ok(!existsSync(launcher) && !existsSync(runtime), 'Never reuse a runtime attempt'); mkdirSync(evidence, { recursive: true }); mkdirSync(launcher, { recursive: true }); mkdirSync(runtime, { recursive: true });
    for (const leaf of ['temp', 'home', 'appdata', 'localappdata', 'cache']) mkdirSync(resolve(launcher, leaf));
    const env = { ...process.env, TEMP: resolve(launcher, 'temp'), TMP: resolve(launcher, 'temp'), USERPROFILE: resolve(launcher, 'home'), APPDATA: resolve(launcher, 'appdata'), LOCALAPPDATA: resolve(launcher, 'localappdata'),
      PSModuleAnalysisCachePath: resolve(launcher, 'cache/ps-modules'), NODE_DISABLE_COMPILE_CACHE: '1', LOG_LEVEL: 'silent', DEBUG: '', PWDEBUG: '', DB_PATH: resolve(launcher, 'fallback.db'), NODE_ENV: 'test',
      MAP_PROVIDER: 'local', AMAP_WEB_KEY: '', LLM_API_KEY: '', LLM_BASE_URL: '', LLM_MODEL: '', LLM_FALLBACK_MODELS: '', ASKWAY_BROWSER_TMP_ROOT: runtime, ASKWAY_EVIDENCE_DIR: evidence };
    const before = frozenHashes(), start = performance.now(), startedAt = new Date().toISOString(); let stdout = '', stderr = '', childPid;
    const status = await new Promise((yes, no) => { const processChild = spawn(process.execPath, [self, '--child', name, runName], { cwd: launcher, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); childPid = processChild.pid;
      processChild.stdout.on('data', chunk => stdout += chunk); processChild.stderr.on('data', chunk => stderr += chunk); processChild.on('error', no); processChild.on('close', code => yes(code)); });
    const after = frozenHashes(), endedAt = new Date().toISOString();
    const safe = (stdout + stderr).replace(/data:text\/javascript;base64,[A-Za-z0-9+/=]+/g, '[IN_MEMORY_SCRIPT]').replace(/https?:\/\/[^\s<>"']+/g, '[URL_REDACTED]').replace(/Bearer\s+[^\s"']+/g, 'Bearer [REDACTED]').replace(/((?:key|token|secret|password)\s*[=:]\s*)[^\s,;"']+/gi, '$1[REDACTED]');
    writeFileSync(resolve(evidence, 'command.log'), safe, { flag: 'wx' });
    let result; try { result = JSON.parse(readFileSync(resolve(evidence, 'result.json'), 'utf8')); } catch {}
    const archivedResult = JSON.parse(readFileSync(resolve(dev, 'docs/along-route-poi-2026-11-06/browser', archives[name].ledger, 'result.json'), 'utf8'));
    const expectedNames = archivedResult.checks.map(check => check.name), names = (result?.checks ?? []).map(check => check.name);
    const sourcesUnchanged = JSON.stringify(before) === JSON.stringify(after), ledgerUnchanged = JSON.stringify(names) === JSON.stringify(expectedNames);
    const actualSdk = name === 'g3real' && result?.realSdk === true && result?.sdkObserverForwardsOriginalCalls === true;
    const softwareWebGl = name === 'g3real' && result?.runtimeSoftwareRendering === true && (result?.visualDiagnostics ?? []).length > 0 && result.visualDiagnostics.every(item => item.webglAvailable && item.softwareRenderer);
    const passed = status === 0 && result?.passed === true && names.length === 17 && expectedNames.length === 17 && ledgerUnchanged && sourcesUnchanged && result?.pageErrors === 0 && (name !== 'g3real' || (actualSdk && softwareWebGl));
    const record = { suite: name, command: `node dev/scripts/verify-g3-full-browser-regression.mjs ${name} ${runName}`, startedAt, endedAt, durationSeconds: (performance.now() - start) / 1000, childPid, childExited: true, exitCode: status,
      expected: 17, tests: names.length, passed: passed ? 17 : 0, failed: passed ? 0 : 1, skipped: Math.max(0, 17 - names.length), verified: passed, originalCoreChecks: 11, originalIntentChecks: 6, originalCheckNamesPreserved: ledgerUnchanged,
      sourceBefore: before, sourceAfter: after, sourcesUnchanged, archiveSha256: archives[name].sha256, originalVerifierSha256: originalHash, actualSdk, softwareWebGl, routePoiLocationSynthetic: true, physicalGps: false, physicalDevice: false,
      pageErrors: result?.pageErrors ?? null, actualSdkComplete: result?.screenshots?.filter(item => typeof item === 'object').every(item => item.actualSdkComplete === true) ?? false,
      resultPath: relative(project, resolve(evidence, 'result.json')).split(sep).join('/'), scratchPath: relative(workspace, resolve(runtime)).split(sep).join('/'), failedPhase: result?.failedPhase, failureReasonCode: result?.failureReasonCode, resourceCleanup: 'Original verifier finally closed context, Vite, API, and SQLite; child exited. Fresh workspace cache/profile/DB retained for audit.' };
    writeNew(resolve(evidence, 'command-run.json'), record); runs.push(record);
    process.stdout.write(JSON.stringify({ suite: name, expected: 17, tests: names.length, passed: record.passed, failed: record.failed, skipped: record.skipped, exitCode: status, ledgerUnchanged, sourcesUnchanged, actualSdk, softwareWebGl }) + '\n');
    if (!passed) { process.exitCode = 1; break; }
  }
  const passed = runs.length === requested.length && runs.every(run => run.verified);
  writeNew(resolve(root, 'summary.json'), { createdAt: new Date().toISOString(), scope: 'Replay of original archived G3 11 core + 6 refresh-intent UI assertion blocks; independent per-suite counts', requested, passed, expectedPerSuite: 17, actualPerSuite: runs.map(run => ({ suite: run.suite, tests: run.tests, passed: run.passed, verified: run.verified })),
    supplementalObservationsNotAdded: 'Root earlier 11-check executions stay separate; they are never accumulated to reach 17.', productsModified: false, archivesModified: false, serverLimiterModified: false, workspaceIsolation: true, runs });
  if (!passed) process.exitCode = 1;
}
