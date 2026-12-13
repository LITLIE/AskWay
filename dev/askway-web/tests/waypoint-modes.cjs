const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {harness}=require('./ui-regressions.cjs');
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'../../fixtures/waypoint-modes.json'),'utf8'));
const points=JSON.parse(fs.readFileSync(path.join(__dirname,'../../fixtures/route-stops.json'),'utf8')).cases.find(c=>c.id==='web-two').routeStops;
const guard=harness('src/utils/tripSave.ts').exports.tripSaveBlockReason;
let tests=0,failed=0;
for(const c of fixture.cases){tests++;try{assert.equal(guard({routeStops:points,...(c.mode===undefined?{}:{waypointMode:c.mode})}),null);console.log(`PASS ${c.id}`)}catch(e){failed++;console.log(`FAIL ${c.id}: ${e.message}`)}}
for(const mode of fixture.invalidModes){tests++;try{assert.ok(guard({routeStops:points,waypointMode:mode}));console.log(`PASS invalid ${String(mode)}`)}catch(e){failed++;console.log(`FAIL invalid ${String(mode)}: ${e.message}`)}}
console.log(`${tests-failed}/${tests} passed; ${failed} failed; 0 skipped`);process.exitCode=failed?1:0;
