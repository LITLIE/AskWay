// Test setup for existing route/ownership regressions. Builds a real validated
// displayed selection before exercising the new receipt-required mutation API.
// New quote/adoption assertions live in goal-acceptance.test.mjs and call HTTP directly.
import {getConfirmedPreference} from '../../dist/modules/condition/service.js';
import {listAttractions} from '../../dist/modules/content/service.js';
import {mapProvider} from '../../dist/modules/map/index.js';
import {resolveRoutePoint,rebuildJourney} from '../../dist/modules/planner/order.js';
import {generateFromPreference,recomputeItinerary,adoptItinerary,undoRecomputeItinerary} from '../../dist/modules/planner/service.js';
import {validate} from '../../dist/modules/validator/service.js';
import {buildSummary} from '../../dist/modules/planner/explain.js';
import {receiptFor} from '../../dist/modules/planner/receipt.js';
import {saveTrip} from '../../dist/modules/tripplan/service.js';
import {AppError,ErrorCode} from '../../dist/shared/errors.js';
export async function displayedSelection(userId,{activities,destinationLegMode,provider=mapProvider}={}){
 const pref=getConfirmedPreference(userId);
 if(!activities)return generateFromPreference(pref,{provider});
 const all=listAttractions(),origin=await resolveRoutePoint(pref.origin,all,provider),destination=await resolveRoutePoint(pref.destination,all,provider);
 const spots=activities.map(a=>all.find(x=>x.attractionId===a.attractionId));
 if(new Set(activities.map(a=>a.attractionId)).size!==activities.length||activities.some((a,i)=>a.seq!==i+1))throw new AppError(ErrorCode.VALIDATION_FAILED,'显示选择不得重复且序号连续');
 if(spots.some(a=>!a))throw new AppError(ErrorCode.VALIDATION_FAILED,'测试显示选择必须使用真实目录身份');
 const journey=await rebuildJourney(pref,spots,origin,destination,provider,[...activities.map(a=>a.legMode),...(destinationLegMode?[destinationLegMode]:[])],Date.now()+5000,all);
 const validation=validate(journey.activities,pref,{attractions:all,legs:journey.legs,origin,destination});
 if(!validation.passed)throw new AppError(ErrorCode.NO_FEASIBLE_PLAN,validation.violations.map(v=>v.message).join('；'));
 return receiptFor(pref,{...journey,status:'OK',validation,summary:buildSummary(journey.activities,validation,journey.legs),explanations:[],warnings:[],estimated:validation.verdict==='ESTIMATED',adjustments:[]});
}
export async function saveSelection(userId,options={}){
 const displayed=await displayedSelection(userId,options);
 const result=await saveTrip(userId,{...options,planReceipt:displayed.planReceipt});
 return result.status==='REVIEW_REQUIRED'&&result.canSave
  ?saveTrip(userId,{reviewToken:result.reviewToken,expectedVersionNo:options.expectedVersionNo,provider:options.provider}):result;
}
const clientReceipts=new Map();
export async function adoptSelectionEdit(userId,overrides={}){
 const displayed=await displayedSelection(userId,{activities:overrides.baseActivities,destinationLegMode:overrides.destinationLegMode});
 const preview=await recomputeItinerary(userId,{...overrides,basePlanReceipt:displayed.planReceipt});
 const result={...preview,...adoptItinerary(userId,{proposalToken:preview.proposalToken})};clientReceipts.set(userId,result.planReceipt);return result;
}
export async function undoSelectionEdit(userId,input){
 const result=await undoRecomputeItinerary(userId,{...input,basePlanReceipt:clientReceipts.get(userId)});clientReceipts.set(userId,result.planReceipt);return result;
}
