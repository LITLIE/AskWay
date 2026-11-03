/** Offline verification using existing dependencies. No package manager, browser or Gradle. */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspace = resolve(root, '../..');
const temp = resolve(workspace, '.agent_tmp/askway-audit/verification');
const evidence = resolve(root, process.env.ASKWAY_EVIDENCE_DIR || 'docs/upgrade-2026-10-09');
if (!evidence.startsWith(root + '/') && !evidence.startsWith(root + '\\')) throw new Error('Evidence must stay inside the project');
mkdirSync(temp, { recursive:true });
mkdirSync(evidence, { recursive:true });
const node = process.execPath;
if (Number(process.versions.node.split('.')[0]) !== 22) {
  throw new Error('Use Node 22 for the installed better-sqlite3 native module; see README. No runtime will be installed.');
}
const env = {...process.env,TEMP:temp,TMP:temp,NODE_DISABLE_COMPILE_CACHE:'1'};
const records = [];
function run(name, cwd, args) {
  const result = spawnSync(node, args, {cwd,env,encoding:'utf8',maxBuffer:16*1024*1024,windowsHide:true});
  writeFileSync(resolve(evidence, `${name}.log`), (result.stdout ?? '') + (result.stderr ?? ''), 'utf8');
  records.push({name,exitCode:result.status,error:result.error?.message});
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
  run('web-state-regressions', web, ['tests/state-regressions.cjs']);
  run('web-ui-regressions', web, ['tests/ui-regressions.cjs']);
  run('web-map-regressions', web, ['tests/map-lifecycle.cjs']);
  run('web-route-experience', web, ['tests/route-experience.cjs']);
  run('web-build', web, ['node_modules/vite/bin/vite.js','build']);
} finally {
  // temp is a fixed child of the verified workspace; never follow a user-provided deletion path.
  if (!temp.startsWith(workspace + '/') && !temp.startsWith(workspace + '\\')) throw new Error('Unsafe cleanup path');
  rmSync(temp,{recursive:true,force:true});
}
