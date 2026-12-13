import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const evidence = dirname(fileURLToPath(import.meta.url));
const project = resolve(evidence, '../../..');
const workspace = resolve(project, '../..');
const temp = resolve(workspace, '.agent_tmp/askway-market-20261025');
mkdirSync(temp, { recursive: true });
const env = { ...process.env, TEMP: temp, TMP: temp, NODE_DISABLE_COMPILE_CACHE: '1' };
const summary = { checkedAt: new Date().toISOString(), node: process.version, checks: [], dateSemantics: [], sourceMetrics: [] };

for (const [name, args] of [
  ['web-typecheck', ['node_modules/typescript/bin/tsc', '-b']],
  ['web-state-regressions', ['tests/state-regressions.cjs']],
  ['web-ui-regressions', ['tests/ui-regressions.cjs']],
  ['web-map-regressions', ['tests/map-lifecycle.cjs']],
  ['web-build', ['node_modules/vite/bin/vite.js', 'build']],
]) {
  const result = spawnSync(process.execPath, args, { cwd: resolve(project, 'askway-web'), env, encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
  writeFileSync(resolve(evidence, `${name}.log`), (result.stdout ?? '') + (result.stderr ?? ''), 'utf8');
  summary.checks.push({ name, exitCode: result.status, error: result.error?.message });
  console.log(`${name}: ${result.status === 0 ? 'PASS' : 'FAIL'}`);
}

const { parseTripDate } = await import(pathToFileURL(resolve(project, 'askway-server/dist/modules/dialog/rules-engine.js')).href);
const ActualDate = globalThis.Date;
try {
  for (const date of ['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25']) {
    const timestamp = ActualDate.parse(`${date}T04:00:00Z`);
    globalThis.Date = class extends ActualDate {
      constructor(...args) { super(...(args.length ? args : [timestamp])); }
      static now() { return timestamp; }
    };
    summary.dateSemantics.push({ todayInZhuhai: date, thisSaturday: parseTripDate('这周六去'), nextSaturday: parseTripDate('下周六去') });
  }
} finally { globalThis.Date = ActualDate; }

function visit(path) {
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const file = resolve(path, entry.name);
    if (entry.isDirectory()) visit(file);
    else if (/\.(ts|tsx|kt)$/.test(entry.name)) summary.sourceMetrics.push({ file: relative(project, file).replaceAll('\\', '/'), lines: readFileSync(file, 'utf8').split('\n').length });
  }
}
for (const folder of ['askway-server/src', 'askway-web/src', 'askway-android/app/src/main/java']) visit(resolve(project, folder));
summary.sourceMetrics.sort((a, b) => b.lines - a.lines);
const coordinates = JSON.parse(readFileSync(resolve(project, 'askway-server/src/db/data/public-coordinates-2026-10.json'), 'utf8'));
const seed = readFileSync(resolve(project, 'askway-server/src/db/seed.ts'), 'utf8');
const narratives = [...seed.matchAll(/narration: '([^']*)'/g)].map(x => x[1]);
summary.content = { seedAttractions: narratives.length, guideCharacters: narratives.map(x => x.length), publicCoordinateRecords: coordinates.records.length, verifiedEntrancesInPublicReferences: coordinates.records.filter(x => x.entranceVerified).length };
writeFileSync(resolve(evidence, 'review-probes.json'), JSON.stringify(summary, null, 2), 'utf8');
console.log(JSON.stringify({ dateSemantics: summary.dateSemantics, content: summary.content, largestSources: summary.sourceMetrics.slice(0, 8) }, null, 2));
process.exitCode = summary.checks.some(x => x.exitCode !== 0) ? 1 : 0;
