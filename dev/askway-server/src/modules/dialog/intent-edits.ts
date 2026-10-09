import type { Attraction, Preference } from '../../shared/types.js';
import type { ConditionPatch } from '../condition/service.js';
import { normalizeRefs } from '../condition/service.js';
import { extractByRules, extractMentionTokens, findKnownAttractions, MUST_WITHDRAWAL } from './rules-engine.js';

/** Explicit operations are applied in sentence order; unspecified fields never change. */
export function applyPlaceIntent(text: string, current: Preference, extracted: ConditionPatch, attractions: Attraction[]) {
  const patch = { ...extracted };
  let must = [...current.mustVisit], avoid = [...current.avoidVisit];
  const unresolved = { mustVisit: [...(current.unresolvedPlaces?.mustVisit ?? [])], avoidVisit: [...(current.unresolvedPlaces?.avoidVisit ?? [])] };
  let handled = false;
  const changes: string[] = [];
  for (const clause of text.split(/[，,。；;\n]/)) {
    const names = findKnownAttractions(clause, attractions), ids = normalizeRefs(names);
    const extractedClause = extractByRules(clause, attractions);
    const newMust = extractedClause.unmatchedMustVisit ?? [], newAvoid = extractedClause.unmatchedAvoidVisit ?? [];
    const replaceList = /(?:必去|不去)(?:清单|景点|要求)?(?:改成|改为|换成|设为)/.test(clause);
    const mentions = extractMentionTokens(clause);
    const pendingMust = unresolved.mustVisit.filter(name => mentions.includes(name));
    const pendingAvoid = unresolved.avoidVisit.filter(name => mentions.includes(name));
    if (/清空.*必去|清除.*必去|(?:取消|删除|移除)(?:所有|全部)(?:的)?必去/.test(clause)) {
      must = []; unresolved.mustVisit = []; handled = true; changes.push('已清空必去清单，其他条件保持不变');
    } else if (/清空.*不去|清除.*不去|(?:取消|删除|移除)(?:所有|全部)(?:的)?不去/.test(clause)) {
      avoid = []; unresolved.avoidVisit = []; handled = true; changes.push('已清空不去清单');
    } else if (MUST_WITHDRAWAL.test(clause) || (/(取消|删除|移除|不再)/.test(clause) && !/不去/.test(clause) && (/必去|必须去/.test(clause) || pendingMust.length > 0))) {
      must = must.filter(id => !ids.includes(id)); unresolved.mustVisit = unresolved.mustVisit.filter(name => !pendingMust.includes(name));
      handled = true; changes.push(`已解除必去要求：${[...names, ...pendingMust].join('、') || '本次未匹配到已记录地点'}`);
    } else if (/(取消|删除|移除)/.test(clause) && /不去|排除/.test(clause)) {
      avoid = avoid.filter(id => !ids.includes(id)); unresolved.avoidVisit = unresolved.avoidVisit.filter(name => !pendingAvoid.includes(name));
      handled = true; changes.push('已取消本次指定的不去要求');
    } else if (/不想去|不要去|别去|不用去|不去|排除|避开/.test(clause) && (ids.length || newAvoid.length)) {
      must = must.filter(id => !ids.includes(id)); avoid = [...new Set([...(replaceList ? [] : avoid), ...ids])];
      unresolved.avoidVisit = [...new Set([...(replaceList ? [] : unresolved.avoidVisit), ...newAvoid])];
      unresolved.mustVisit = unresolved.mustVisit.filter(name => !newAvoid.includes(name)); handled = true;
    } else if (/必去|一定要去|必须去|(?<!不)想去|想看|要看|打卡/.test(clause) && (ids.length || newMust.length)) {
      must = [...new Set([...(replaceList ? [] : must), ...ids])]; avoid = avoid.filter(id => !ids.includes(id));
      unresolved.mustVisit = [...new Set([...(replaceList ? [] : unresolved.mustVisit), ...newMust])];
      unresolved.avoidVisit = unresolved.avoidVisit.filter(name => !newMust.includes(name)); handled = true;
    }
  }
  if (handled) { patch.mustVisit = must; patch.avoidVisit = avoid; }
  return { patch, unresolved, handled, changes };
}
