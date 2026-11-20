import test,{after} from 'node:test';import assert from 'node:assert/strict';import {mkdirSync,mkdtempSync,rmSync} from 'node:fs';import {resolve} from 'node:path';import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';import Database from 'better-sqlite3';
const workspace=resolve(fileURLToPath(new URL('../../../../',import.meta.url))),parent=resolve(workspace,'.agent_tmp/askway-route-stops/migration');mkdirSync(parent,{recursive:true});const run=mkdtempSync(resolve(parent,'run-'));
Object.assign(process.env,{DB_PATH:resolve(run,'legacy.db'),TEMP:run,TMP:run,NODE_ENV:'test',MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',LOG_LEVEL:'silent',JWT_SECRET:'route-stops-migration-disposable-0123456789'});
const baseline=spawnSync('git',['show','fa29d3f:dev/askway-server/src/db/schema.sql'],{cwd:resolve(workspace,'问途立项'),encoding:'utf8',windowsHide:true});assert.equal(baseline.status,0);
const raw=new Database(process.env.DB_PATH);raw.exec(baseline.stdout);
assert.equal(raw.prepare('PRAGMA table_info(PREFERENCE)').all().some(c=>c.name==='route_stops'),false);
raw.prepare('INSERT INTO USER VALUES(?,?,?,?,?,?,?)').run('U-legacy-stop','legacy-stop','hash','salt','旧合成账号','2026-01-01','2026-01-01');
raw.prepare(`INSERT INTO PREFERENCE(pref_id,user_id,origin,destination,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?)`).run('P-legacy-stop','U-legacy-stop','旧合成同址','旧合成同址','CONFIRMED','2026-01-01','2026-01-01');
const point={name:'旧合成同址',coord:{lat:22.2,lng:113.3}},snapshot={origin:point,destination:point,routeComplete:true,timeZone:'Asia/Shanghai',activities:[],legs:[{seq:1,from:point,to:point,mode:'WALK',source:'estimate',seconds:0,meters:0,noMovement:true,plannedDepart:'2026-01-01T00:00:00Z',plannedArrive:'2026-01-01T00:00:00Z'}]};
raw.prepare(`INSERT INTO TRIP_VERSION(version_id,user_id,version_no,status,summary,confirmed_pref_snapshot,journey_snapshot,created_at,updated_at) VALUES(?,?,1,'CONFIRMED','{}','{}',?,?,?)`).run('V-legacy-stop','U-legacy-stop',JSON.stringify(snapshot),'2026-01-01','2026-01-01');raw.close();
const database=await import('../dist/db/index.js');assert.equal(database.resolveDbPath(),process.env.DB_PATH);
const cond=await import('../dist/modules/condition/service.js'),trips=await import('../dist/modules/tripplan/service.js');
after(()=>{database.closeDatabase();rmSync(run,{recursive:true,force:true});});
test('append migration keeps legacy account/preference/version bytes and supplies MANUAL default',()=>{
  const db=database.getDb(),columns=db.prepare('PRAGMA table_info(PREFERENCE)').all();assert.ok(columns.some(c=>c.name==='route_stops'));assert.ok(columns.some(c=>c.name==='waypoint_mode'));
  assert.equal(db.prepare('SELECT account FROM USER WHERE user_id=?').get('U-legacy-stop').account,'legacy-stop');
  const pref=cond.getPreference('U-legacy-stop');assert.equal(pref.routeStops,null);assert.equal(pref.waypointMode,'MANUAL');assert.equal(pref.origin,'旧合成同址');
  assert.equal(db.prepare('SELECT journey_snapshot FROM TRIP_VERSION WHERE version_id=?').get('V-legacy-stop').journey_snapshot,JSON.stringify(snapshot));
});
test('migration is recorded once and repeated initialization keeps old versions',()=>{
  database.closeDatabase();const db=database.getDb();assert.equal(db.prepare('SELECT COUNT(*) n FROM DATA_MIGRATION WHERE migration_id=?').get('route-stops-2026-11-05-v1').n,1);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM TRIP_VERSION').get().n,1);
});
test('historical same-coordinate snapshot still reads without new protocol rejection',()=>{
  const detail=trips.getTripById('U-legacy-stop','V-legacy-stop');assert.deepEqual(detail.origin,point);assert.deepEqual(detail.destination,point);assert.equal(detail.legs[0].noMovement,true);assert.equal(detail.routeStops,undefined);
});
