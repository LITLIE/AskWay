/**
 * _tools/test-rules-engine.mjs —— 规则引擎中文语义抽取的单元级验证
 *
 * 运行：cd askway-server && npx tsx ../_tools/test-rules-engine.mjs
 * 覆盖：相对日期 / 星期 / 显式日期 / 人数（显式+关系词）/ 预算（金额+口径）/
 *       步行上限（显式+模糊默认）/ 景点名称包含匹配（必去/不去）/ 真实端到端串。
 *
 * 说明：rules-engine 为纯函数（类型导入在编译期擦除），可直接被 tsx 加载。
 */

import {
  extractByRules,
  parseTripDate,
  parsePartySize,
  parseBudget,
  parseWalkLimitMeters,
  parseDepartTime,
  parseDurationMinutes,
} from '../askway-server/src/modules/dialog/rules-engine.ts';

// 与 src/db/seed.ts 一致的 20 个景点（含 ID，测试用，避免依赖 DB）
const ATTRACTIONS = [
  ['ZS-001', '珠海渔女'], ['ZS-002', '香炉湾沙滩'], ['ZS-003', '城市阳台'], ['ZS-004', '珠海大剧院（日月贝）'],
  ['ZS-005', '野狸岛'], ['ZS-006', '海滨泳场'], ['ZS-007', '海滨公园'], ['ZS-008', '海天公园'],
  ['ZS-009', '海天公园沙滩'], ['ZS-010', '景山公园'], ['ZS-011', '珠海博物馆'], ['ZS-012', '珠海规划展览馆'],
  ['ZS-013', '菱角咀慢行系统'], ['ZS-014', '爱情邮局（城市客厅）'], ['ZS-015', '香山公园'], ['ZS-016', '圆明新园'],
  ['ZS-017', '九洲港'], ['ZS-018', '珠海观光巴士（情侣路线）'], ['ZS-019', '唐家湾古镇'], ['ZS-020', '港珠澳大桥观景点'],
].map(([attractionId, name]) => ({ attractionId, name }));

const ID_BY_NAME = new Map(ATTRACTIONS.map((a) => [a.name, a.attractionId]));

/** 名称数组 → ID 数组（模拟后端 normalizeRefs）。 */
function toIds(names) {
  return (names ?? []).map((n) => ID_BY_NAME.get(n) ?? n);
}

let passed = 0;
let failed = 0;

/** 断言相等。 */
function eq(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) { passed += 1; console.log(`  ✅ ${label}  → ${JSON.stringify(actual)}`); }
  else { failed += 1; console.log(`  ❌ ${label}  → 实际 ${JSON.stringify(actual)} / 期望 ${JSON.stringify(expected)}`); }
}

/** 断言包含子集（actual 至少包含 expected 的所有元素）。 */
function contains(label, actual, expectedList) {
  const list = Array.isArray(actual) ? actual : [];
  const missing = expectedList.filter((x) => !list.includes(x));
  if (missing.length === 0) { passed += 1; console.log(`  ✅ ${label}  → ${JSON.stringify(list)}`); }
  else { failed += 1; console.log(`  ❌ ${label}  → 实际 ${JSON.stringify(list)} 缺 ${JSON.stringify(missing)}`); }
}

/** 距今天数（本地时区）。 */
function daysFromToday(iso) {
  const today = new Date();
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  return Math.round((target.getTime() - base.getTime()) / 86_400_000);
}

const todayDow = new Date().getDay();
const thisSaturday = (6 - todayDow + 7) % 7; // 0=今天（周六）

console.log('==================== 1) 相对日期 / 星期 / 显式日期 ====================');
eq('明天 → +1', daysFromToday(parseTripDate('明天去玩')), 1);
eq('大后天 → +3', daysFromToday(parseTripDate('大后天出发')), 3);
eq('后天 → +2', daysFromToday(parseTripDate('后天去')), 2);
eq('今天 → +0', daysFromToday(parseTripDate('今天去')), 0);
eq('显式 ISO 2026-10-11', parseTripDate('定在2026-10-11'), '2026-10-11');
eq('中文日 10月11日 → 当年', parseTripDate('10月11日去'), `${new Date().getFullYear()}-10-11`);
eq('简写 10/11 → 当年', parseTripDate('10/11 去'), `${new Date().getFullYear()}-10-11`);
eq('这周六 → 本(未来最近)周六', daysFromToday(parseTripDate('这周六去')), thisSaturday);
eq('本周六 = 这周六', daysFromToday(parseTripDate('本周六去')), thisSaturday);
{
  const bare = daysFromToday(parseTripDate('周六去'));
  const expectedBare = thisSaturday === 0 ? 7 : thisSaturday;
  eq('裸「周六」→ 未来最近（今天即周六则下周）', bare, expectedBare);
}
eq('下周六年份正确', new Date(parseTripDate('下周六去')).getDay(), 6);
// On Sunday, the next upcoming Saturday and next calendar week's Saturday are the same day.
const nextCalendarSaturday = 7 - ((todayDow + 6) % 7) + 5;
eq('下周六 → 下一自然周（周一为周首）的周六', daysFromToday(parseTripDate('下周六去')), nextCalendarSaturday);
eq('星期日 → 周日', new Date(parseTripDate('星期日去')).getDay(), 0);
eq('无日期 → null（不臆造）', parseTripDate('随便哪天'), null);

console.log('\n==================== 2) 出发时间 / 时长 ====================');
eq('上午9点 → 09:00', parseDepartTime('上午9点出发'), '09:00');
eq('下午3点半 → 15:30', parseDepartTime('下午3点半'), '15:30');
eq('9:30 → 09:30', parseDepartTime('9:30出发'), '09:30');
eq('6个小时 → 360', parseDurationMinutes('玩6个小时'), 360);
eq('半天 → 240', parseDurationMinutes('玩半天'), 240);

console.log('\n==================== 3) 人数（显式 + 关系词推断） ====================');
eq('3个人 → 3', parsePartySize('我们3个人'), 3);
eq('我们5人 → 5', parsePartySize('我们5人一起'), 5);
eq('两个人 → 2', parsePartySize('两个人去'), 2);
eq('一家三口 → 3', parsePartySize('一家三口出行'), 3);
eq('和女朋友 → 2', parsePartySize('和女朋友一起去'), 2);
eq('和老公 → 2', parsePartySize('和老公周末玩'), 2);
eq('一个人 → 1', parsePartySize('一个人去'), 1);
eq('独自 → 1', parsePartySize('独自前往'), 1);
eq('未提及 → null', parsePartySize('去珠海玩'), null);

console.log('\n==================== 4) 预算（金额 + 口径） ====================');
eq('预算200块 → 200/PER_GROUP(默认)', parseBudget('预算200块'), { amount: 200, scope: 'PER_GROUP' });
eq('预算200元 → 200', parseBudget('预算200元'), { amount: 200, scope: 'PER_GROUP' });
eq('人均100 → 100/PER_PERSON', parseBudget('人均100'), { amount: 100, scope: 'PER_PERSON' });
eq('总共300 → 300/PER_GROUP', parseBudget('总共300块'), { amount: 300, scope: 'PER_GROUP' });
eq('未提及预算 → null', parseBudget('去珠海玩'), null);

console.log('\n==================== 5) 步行上限（显式 + 模糊默认） ====================');
eq('步行不超过5公里 → 5000', parseWalkLimitMeters('步行不超过5公里'), 5000);
eq('走3公里以内 → 3000', parseWalkLimitMeters('走3公里以内'), 3000);
eq('最多走 5000 米 → 5000', parseWalkLimitMeters('最多走 5000 米'), 5000);
eq('走路别太多 → 3000(默认值假设)', parseWalkLimitMeters('走路别太多'), 3000);
eq('不想走太多 → 3000', parseWalkLimitMeters('不想走太多'), 3000);
eq('腿脚不好 → 3000', parseWalkLimitMeters('腿脚不好'), 3000);
eq('不介意走路 → null(无强约束)', parseWalkLimitMeters('不介意走路'), null);

console.log('\n==================== 6) 景点匹配（别名 + 名称包含） ====================');
contains('不想去博物馆 → 珠海博物馆', extractByRules('不想去博物馆', ATTRACTIONS).avoidVisit, ['珠海博物馆']);
contains('必须去珠海渔女和日月贝 → 2 个必去', extractByRules('必须去珠海渔女和日月贝', ATTRACTIONS).mustVisit, ['珠海渔女', '珠海大剧院（日月贝）']);
contains('简称「渔女」→ 珠海渔女', extractByRules('一定要去渔女', ATTRACTIONS).mustVisit, ['珠海渔女']);
contains('简称「大剧院」→ 珠海大剧院（日月贝）', extractByRules('想去大剧院看看', ATTRACTIONS).mustVisit, ['珠海大剧院（日月贝）']);
contains('排除规划展览馆 → 珠海规划展览馆', extractByRules('排除规划展览馆', ATTRACTIONS).avoidVisit, ['珠海规划展览馆']);
eq('「不想去博物馆」不误判为必去', extractByRules('不想去博物馆', ATTRACTIONS).mustVisit, undefined);

console.log('\n============ 6b) 幻觉防护 + 名称→ID 映射（回归用例）============');
{
  const f = extractByRules('想去世博馆和日月贝', ATTRACTIONS);
  eq('世博馆 → 不匹配（mustVisit 仅 ZS-004）', toIds(f.mustVisit), ['ZS-004']);
  contains('世博馆 → 进入 unmatchedMustVisit（不静默丢弃）', f.unmatchedMustVisit, ['世博馆']);
}
{
  const f = extractByRules('必须去东方明珠', ATTRACTIONS);
  eq('东方明珠（完全不存在）→ 不匹配', f.mustVisit, undefined);
  contains('东方明珠 → unmatchedMustVisit', f.unmatchedMustVisit, ['东方明珠']);
}
eq('渔女 → ZS-001', toIds(extractByRules('一定要去渔女', ATTRACTIONS).mustVisit), ['ZS-001']);
eq('珠海渔女 → ZS-001', toIds(extractByRules('一定要去珠海渔女', ATTRACTIONS).mustVisit), ['ZS-001']);
eq('日月贝 → ZS-004', toIds(extractByRules('想看日月贝', ATTRACTIONS).mustVisit), ['ZS-004']);
eq('珠海大剧院 → ZS-004', toIds(extractByRules('必须去珠海大剧院', ATTRACTIONS).mustVisit), ['ZS-004']);
eq('博物馆 → ZS-011', toIds(extractByRules('想去看博物馆', ATTRACTIONS).mustVisit), ['ZS-011']);
eq('野狸岛 → ZS-005', toIds(extractByRules('想去野狸岛', ATTRACTIONS).mustVisit), ['ZS-005']);
eq('规划馆 → ZS-012（显式别名表）', toIds(extractByRules('必去规划馆', ATTRACTIONS).mustVisit), ['ZS-012']);
{
  const f = extractByRules('不想去博物馆', ATTRACTIONS);
  eq('不想去博物馆 → avoid=ZS-011 且无 unmatched', { avoid: toIds(f.avoidVisit), un: f.unmatchedAvoidVisit ?? [] }, { avoid: ['ZS-011'], un: [] });
}
eq('必须去珠海渔女 → 无 unmatched', extractByRules('必须去珠海渔女', ATTRACTIONS).unmatchedMustVisit, undefined);
{
  const f = extractByRules('不想去外星人基地', ATTRACTIONS);
  eq('不想去外星人基地 → avoid 为空', f.avoidVisit ?? [], []);
  contains('不想去外星人基地 → unmatchedAvoidVisit', f.unmatchedAvoidVisit, ['外星人基地']);
}

console.log('\n==================== 7) 起终点 ====================');
{
  const f = extractByRules('从海滨泳场出发去野狸岛', ATTRACTIONS);
  eq('origin = 海滨泳场', f.origin, '海滨泳场');
  eq('destination = 野狸岛', f.destination, '野狸岛');
}

console.log('\n==================== 8) 真实端到端串（队首真实输入） ====================');
{
  const input = '我这周六上午9点出发，和女朋友在珠海情侣路玩6个小时，预算200块，必须去珠海渔女和日月贝，不想去博物馆，走路别太多';
  const f = extractByRules(input, ATTRACTIONS);
  console.log('  抽取结果：', JSON.stringify(f, null, 0));
  eq('departTime = 09:00', f.departTime, '09:00');
  eq('durationLimit = 360', f.durationLimit, 360);
  eq('partySize = 2（和女朋友）', f.partySize, 2);
  eq('budgetAmount = 200', f.budgetAmount, 200);
  eq('budgetScope = PER_GROUP（默认）', f.budgetScope, 'PER_GROUP');
  eq('walkLimit = 3000（走路别太多）', f.walkLimit, 3000);
  eq('tripDate 已解析（= 这周六）', daysFromToday(f.tripDate), thisSaturday);
  contains('mustVisit 含 珠海渔女 + 日月贝', f.mustVisit, ['珠海渔女', '珠海大剧院（日月贝）']);
  contains('avoidVisit 含 珠海博物馆', f.avoidVisit, ['珠海博物馆']);
}

console.log(`\n==================== 结果：${passed} 通过 / ${failed} 失败 ====================`);
process.exit(failed === 0 ? 0 : 1);
