import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyPoiGlyphArtifacts,REFERENCE_APK} from './verify-poi-glyph-artifacts.mjs';
const referenceGlyph=process.env.G5_POI_REFERENCE_GLYPH;
const actualGlyph=process.env.G5_POI_ACTUAL_GLYPH;
const candidateSha256=process.env.G5_POI_CANDIDATE_SHA;
assert(referenceGlyph&&actualGlyph&&candidateSha256,'Explicit actual SDK glyph artifact paths and SHA required; no generated fixtures');
const result=verifyPoiGlyphArtifacts({referenceGlyph,actualGlyph,candidateSha256});
test('Actual POI artwork leaves at least 4dp transparent margin inside original 48dp bitmap',()=>{assert.equal(result.marginPassed,true,JSON.stringify({failureCodes:result.failureCodes,margins:result.checks.map(c=>({category:c.category,margin:c.transparentMarginsPx,required:c.requiredMarginPx}))}));});
test('Actual BODY45 SDK capture preserves original 48dp assigned frame and all 12 single POIs',()=>{assert.equal(result.reference.apkSha256,REFERENCE_APK);assert.equal(result.actual.resourceBodyPx,45);assert.deepEqual(result.actual.bitmapSize,[144,144]);assert.equal(result.actual.poiCount,12);assert.equal(result.actual.uniquePngs,4);});
test('Actual same-tier SCENIC/SHOPPING/FOOD opaque white glyph pixels retain reference shape, dimensions and count',()=>{assert.equal(result.whiteGlyphUnchanged,true,JSON.stringify(result.checks.filter(c=>!c.opaqueWhiteGlyphUnchanged)));});

test('Actual meaningful POI foreground reaches 3:1 against its opaque background, including PARK',()=>{assert.equal(result.meaningfulIconContrastPassed,true,JSON.stringify(result.checks.filter(c=>!c.actualAppearance.meaningfulIcon3Passed).map(c=>({category:c.category,appearance:c.actualAppearance}))));});
test('Actual PARK tint keeps observed bounds and ink while visibility deltas admit shared RGB coverage',()=>{assert.equal(result.parkCoverageCompatibleWithTint,true,JSON.stringify(result.checks.filter(c=>c.category==='PARK').map(c=>c.parkCoverageProof)));});
