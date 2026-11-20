import test from 'node:test';
import assert from 'node:assert/strict';
import {auditMapStatusCard,contentOriginInsideRoundedCorner as inside} from './verify-typography-card-corners.mjs';
test('current map status content cannot start under either rounded card corner',()=>{
  const report=auditMapStatusCard();assert.equal(report.checks.length,2);assert.ok(report.passed,JSON.stringify(report));
});
test('an unpadded corner origin is outside the rounded fill',()=>assert.equal(inside(0,0,20,1),false));
test('safe content may enter through either straight edge after the arc',()=>{assert.equal(inside(20,1,20,1),true);assert.equal(inside(1,20,20,1),true);});
test('the upper corner arc has a real geometric boundary',()=>{assert.equal(inside(8,4,20),true);assert.equal(inside(8,3.9,20),false);});
test('stroke reserves interior clearance even for otherwise safe origins',()=>{assert.equal(inside(8,4,20,1),false);assert.equal(inside(10,10,20,1),true);});
test('start and end corner insets are checked independently',()=>{assert.equal(inside(16,12,20,1),true);assert.equal(inside(0,12,20,1),false);});
test('geometry remains equivalent when all physical dimensions scale together',()=>{assert.equal(inside(30,30,60,3),true);assert.equal(inside(0,0,60,3),false);});
