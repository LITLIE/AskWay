/** Offline verification using existing dependencies. No package manager, browser or Gradle. */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync, existsSync, lstatSync, realpathSync } from 'node:fs';
import { dirname, resolve, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspace = resolve(root, '../..');
const temp = resolve(workspace, process.env.ASKWAY_VERIFICATION_TMP || '.agent_tmp/askway-audit/verification');
if (!temp.startsWith(workspace + '/') && !temp.startsWith(workspace + '\\')) throw new Error('Temporary output must stay inside the workspace');
if (process.env.ASKWAY_VERIFICATION_TMP && !/^\.agent_tmp[\\/]askway-g[345][\\/]verification-[a-z0-9-]+$/i.test(process.env.ASKWAY_VERIFICATION_TMP)) throw new Error('Custom verification output must use an isolated verification directory; recovery paths are forbidden');
const workspaceReal=realpathSync(workspace);
for(let ancestor=temp;ancestor.startsWith(workspace+sep);ancestor=dirname(ancestor)) {
  if(existsSync(ancestor) && (lstatSync(ancestor).isSymbolicLink() || !realpathSync(ancestor).startsWith(workspaceReal+sep))) throw new Error('Verification output must not follow a link or junction');
}
const evidence = resolve(root, process.env.ASKWAY_EVIDENCE_DIR || 'docs/upgrade-2026-10-09');
if (!evidence.startsWith(root + '/') && !evidence.startsWith(root + '\\')) throw new Error('Evidence must stay inside the project');
const rootReal=realpathSync(root);
for(let ancestor=evidence;ancestor.startsWith(root+sep);ancestor=dirname(ancestor)) {
  if(existsSync(ancestor) && (lstatSync(ancestor).isSymbolicLink() || !realpathSync(ancestor).startsWith(rootReal+sep))) throw new Error('Evidence must not follow a link or junction');
}
if(existsSync(temp)) throw new Error('Temporary verification output already exists; choose a new run name');
if(existsSync(resolve(evidence,'verification.json'))) throw new Error('Evidence already exists; choose a new run name');
mkdirSync(temp, { recursive:true });
mkdirSync(evidence, { recursive:true });
const node = process.execPath;
if (Number(process.versions.node.split('.')[0]) !== 22) {
  throw new Error('Use Node 22 for the installed better-sqlite3 native module; see README. No runtime will be installed.');
}
const env = {...process.env,TEMP:temp,TMP:temp,NODE_DISABLE_COMPILE_CACHE:'1'};
const records = [];
function run(name, cwd, args) {
  const startedAt=new Date().toISOString(),started=performance.now();
  const result = spawnSync(node, args, {cwd,env,encoding:'utf8',maxBuffer:16*1024*1024,windowsHide:true});
  writeFileSync(resolve(evidence, `${name}.log`), (result.stdout ?? '') + (result.stderr ?? ''), 'utf8');
  const output=(result.stdout??'')+(result.stderr??'');
  let counts;
  if(name==='server-regressions'||name==='g5-device-transport'||name==='g5-viewport-contract'||name==='g5-card-corners'){
    const summary=output.split(/\r?\n/).findLast(line=>line.startsWith('{"tests":'));
    if(summary)counts=JSON.parse(summary);
  }else if(name==='rules-regressions'){
    const match=output.match(/结果：(\d+) 通过 \/ (\d+) 失败/);
    if(match)counts={tests:Number(match[1])+Number(match[2]),passed:Number(match[1]),failed:Number(match[2]),skipped:0};
  }else if(name.startsWith('web-')&&name!=='web-typecheck'&&name!=='web-build'){
    const match=output.match(/(\d+)\/(\d+)[^\r\n]*passed/);
    if(match)counts={tests:Number(match[2]),passed:Number(match[1]),failed:Number(match[2])-Number(match[1]),skipped:0};
  }
  records.push({name,startedAt,endedAt:new Date().toISOString(),durationSeconds:(performance.now()-started)/1000,exitCode:result.status,counts,error:result.error?.message});
  writeFileSync(resolve(evidence, 'verification.json'), JSON.stringify({checkedAt:new Date().toISOString(),node:process.versions.node,checks:records},null,2));
  console.log(`${name}: ${result.status === 0 ? 'PASS' : 'FAIL'} (exit ${result.status})`);
  if (result.status !== 0) throw new Error(`${name} failed; inspect ${resolve(evidence, `${name}.log`)}`);
}
const server = resolve(root,'askway-server');
const web = resolve(root,'askway-web');
try {
  run('server-build', server, ['node_modules/typescript/bin/tsc','-p','tsconfig.json']);
  run('server-assets', server, ['scripts/copy-assets.mjs']);
  run('server-regressions', server, ['--test',`--test-reporter=${pathToFileURL(resolve(root,'scripts/safe-test-reporter.mjs')).href}`,
    ...readdirSync(resolve(server,'tests')).filter(f=>f.endsWith('.test.mjs')).sort().map(f=>`tests/${f}`)]);
  // Reuse the original assertions against the compiled code, avoiding tsx cache writes.
  const rulesScript = resolve(temp,'rules-engine.mjs');
  const rulesSource = readFileSync(resolve(root,'_tools/test-rules-engine.mjs'),'utf8')
    .replace('../askway-server/src/modules/dialog/rules-engine.ts',pathToFileURL(resolve(server,'dist/modules/dialog/rules-engine.js')).href);
  writeFileSync(rulesScript,rulesSource,'utf8');
  run('rules-regressions', server, [rulesScript]);
  run('web-typecheck', web, ['node_modules/typescript/bin/tsc','-b']);
  run('web-product-experience', web, ['tests/product-experience.cjs']);
  run('web-state-regressions', web, ['tests/state-regressions.cjs']);
  run('web-ui-regressions', web, ['tests/ui-regressions.cjs']);
  run('web-map-regressions', web, ['tests/map-lifecycle.cjs']);
  run('web-route-experience', web, ['tests/route-experience.cjs']);
  run('web-route-stops', web, ['tests/route-stops.cjs']);
  run('web-route-count', web, ['tests/route-count.cjs']);
  run('web-point-selection', web, ['tests/point-selection.cjs']);
  run('web-place-search', web, ['tests/place-search.cjs']);
  run('web-location-state', web, ['tests/location-state.cjs']);
  run('web-along-route-pois', web, ['tests/along-route-pois.cjs']);
  run('web-waypoint-modes', web, ['tests/waypoint-modes.cjs']);
  run('web-waypoint-suggestions', web, ['tests/waypoint-suggestions.cjs']);
  run('web-typography-layout', web, ['tests/typography-layout.cjs']);
  run('android-typography-resources', root, ['scripts/verify-typography-resources.mjs','--layouts']);
  run('android-typography-colors', root, ['scripts/verify-typography-colors.mjs']);
  run('g5-device-transport', root, ['--test',`--test-reporter=${pathToFileURL(resolve(root,'scripts/safe-test-reporter.mjs')).href}`,'scripts/g5-adb-transport.test.mjs']);
  run('g5-viewport-contract', root, ['--test',`--test-reporter=${pathToFileURL(resolve(root,'scripts/safe-test-reporter.mjs')).href}`,'scripts/typography-viewport.test.mjs']);
  run('g5-card-corners', root, ['--test',`--test-reporter=${pathToFileURL(resolve(root,'scripts/safe-test-reporter.mjs')).href}`,'scripts/typography-card-corners.test.mjs']);
  run('web-build', web, ['node_modules/vite/bin/vite.js','build']);
} finally {
  // temp is a fixed child of the verified workspace; never follow a user-provided deletion path.
  if (!temp.startsWith(workspace + '/') && !temp.startsWith(workspace + '\\')) throw new Error('Unsafe cleanup path');
  if (!realpathSync(temp).startsWith(workspaceReal+sep) || lstatSync(temp).isSymbolicLink()) throw new Error('Refuse linked cleanup target');
  for(let ancestor=dirname(temp);ancestor.startsWith(workspace+sep);ancestor=dirname(ancestor)) {
    if(lstatSync(ancestor).isSymbolicLink() || !realpathSync(ancestor).startsWith(workspaceReal+sep)) throw new Error('Refuse linked cleanup ancestor');
  }
  rmSync(temp,{recursive:true,force:true});
}
