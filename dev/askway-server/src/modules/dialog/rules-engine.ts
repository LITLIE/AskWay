/**
 * modules/dialog/rules-engine.ts —— 无模型时的规则引擎（降级兜底，RK7）
 *
 * 依据系统设计 §1.1 / §9-T03，并在 T06 补强中文语义抽取：
 *   无 LLM Key 或模型网关故障时，用「关键词 + 正则槽位 + 中文语义规则」从自然语言中提取条件字段。
 *   本模块为**纯函数**（除引用传入的景点列表外无副作用），便于单元测试。
 *
 * 组织方式（按领域分组，便于维护）：
 *   ┌ 1) 中文数字工具
 *   ├ 2) 日期解析（相对日期 / 星期 / 显式日期）
 *   ├ 3) 出发时间解析
 *   ├ 4) 时长解析
 *   ├ 5) 人数解析（显式数字 / 关系词推断）
 *   ├ 6) 预算解析（金额 + 口径）
 *   ├ 7) 步行上限解析（显式 + 模糊表达默认值）
 *   └ 8) 景点匹配（完整提及词 + 明确别名，用于必去/不去）
 *
 * 产出与 `PartialPreferenceFields` 对齐，供 DialogService 合并入条件集。
 */

import type { Attraction } from '../../shared/types.js';
import type { PartialPreferenceFields } from '../model/adapter.js';

// ============================================================
// 1) 中文数字工具
// ============================================================

/** 中文数字字符 → 阿拉伯数字。 */
const CN_NUM: Record<string, number> = {
  零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
};

/** 中文数字串（含「十」组合）正则片段。 */
const CN_NUM_RE = '[零〇一二两三四五六七八九十]+';

/**
 * 解析单个数字（阿拉伯或单个中文数字）。
 * @param s 数字串
 * @returns 数值或 null
 */
function parseSingle(s: string): number | null {
  if (/^\d+$/.test(s)) return Number.parseInt(s, 10);
  const cn = CN_NUM[s];
  return cn === undefined ? null : cn;
}

/**
 * 解析中文/阿拉伯数字为整数（支持「十二」「二十」「二十三」）。
 * @param s 数字串（可含中文数字）
 * @returns 数值或 null
 */
function parseNumber(s: string): number | null {
  const single = parseSingle(s);
  if (single !== null) return single;
  if (s.includes('十')) {
    const [tensRaw = '', onesRaw = ''] = s.split('十');
    const tens = tensRaw === '' ? 1 : (parseSingle(tensRaw) ?? 1);
    const ones = onesRaw === '' ? 0 : (parseSingle(onesRaw) ?? 0);
    return tens * 10 + ones;
  }
  return null;
}

/**
 * 解析「阿拉伯或中文」数字。
 * @param raw 数字串
 * @returns 数值或 null
 */
function parseAnyNumber(raw: string): number | null {
  if (/^\d+(?:\.\d+)?$/.test(raw)) return Number.parseFloat(raw);
  return parseNumber(raw);
}

// ============================================================
// 2) 日期解析（相对日期 / 星期 / 显式日期）
// ============================================================

/** 中文星期 → JS getDay()（周日=0）。 */
const WEEKDAY_NUM: Record<string, number> = {
  日: 0, 天: 0, 七: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6,
};

/** 语言环境无关的日期格式化（本地时区，YYYY-MM-DD）。 */
function formatLocalDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Calendar arithmetic is anchored to the trip's city, independent of server timezone. */
function businessToday(): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const part = (name: string) => parts.find(p => p.type === name)?.value;
  return new Date(`${part('year')}-${part('month')}-${part('day')}T00:00:00Z`);
}

/**
 * 以「服务器本地时间」为基准，返回今天 + days 天的日期（YYYY-MM-DD）。
 * @param days 偏移天数
 * @returns 日期字符串
 */
function shiftLocalDays(days: number): string {
  const now = businessToday();
  now.setUTCDate(now.getUTCDate() + days);
  return formatLocalDate(now);
}

/**
 * 以「服务器本地时间」为基准，计算目标星期几对应的日期。
 * 规则：
 *   - 「下周X」→ 下一周的星期 X；
 *   - 「这周X / 本周X」→ 本周的星期 X（若今天正是该天则取今天）；
 *   - 裸「周X / 星期X」→ 未来最近的该天（若今天正是该天则取下一天）。
 * 边界：如「这周六」而已过（如今天是周日），本周六已过去，则取下一个周六。
 * @param weekChar 星期字符（一~日/天）
 * @param prefix 前缀（'' | 这/本 | 下...）
 * @returns 日期字符串（YYYY-MM-DD）
 */
function resolveWeekday(weekChar: string, prefix: string): string {
  const target = WEEKDAY_NUM[weekChar];
  if (target === undefined) return shiftLocalDays(0);

  const now = businessToday();
  const todayDow = now.getUTCDay();
  let days = (target - todayDow + 7) % 7; // 0 表示今天

  if (/^下/.test(prefix)) {
    // 下周：一定是下一周的该天
    const weeks = Math.max(1, (prefix.match(/下/g) ?? []).length);
    days = weeks * 7 + (target + 6) % 7 - (todayDow + 6) % 7;
  } else if (/^(这|本)$/.test(prefix)) {
    // 这周/本周：0 表示今天；若该天已过则 (target-today+7)%7 已自动落到下周，符合「已过则取下一个」
  } else {
    // 裸「周X」：视作「未来最近的该天」，今天即是则取下一天
    if (days === 0) days = 7;
  }
  return shiftLocalDays(days);
}

/**
 * 解析日期（YYYY-MM-DD）。
 * 支持：显式日期（2026-10-11 / 10月11日 / 10/11）、相对日期（今天/明天/后天/大后天）、星期（这周六/下周六/周六/星期日…）。
 * 未识别到任何日期时返回 null（**不臆造**）。
 * @param text 文本
 * @returns 日期字符串或 null
 */
export function parseTripDate(text: string): string | null {
  // (1) 显式 ISO 日期：2026-10-11
  const iso = text.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    const y = iso[1] ?? '';
    const mo = String(Number.parseInt(iso[2] ?? '1', 10)).padStart(2, '0');
    const d = String(Number.parseInt(iso[3] ?? '1', 10)).padStart(2, '0');
    return `${y}-${mo}-${d}`;
  }

  // (2) 「X月X日/号」：年份取当前年
  const md = text.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/);
  if (md) {
    const y = businessToday().getUTCFullYear();
    const mo = String(Number.parseInt(md[1] ?? '1', 10)).padStart(2, '0');
    const d = String(Number.parseInt(md[2] ?? '1', 10)).padStart(2, '0');
    return `${y}-${mo}-${d}`;
  }

  // (3) 「X/X」简写：年份取当前年
  const slash = text.match(/(?<!\d)(\d{1,2})\s*\/\s*(\d{1,2})(?!\d)/);
  if (slash) {
    const y = businessToday().getUTCFullYear();
    const mo = String(Number.parseInt(slash[1] ?? '1', 10)).padStart(2, '0');
    const d = String(Number.parseInt(slash[2] ?? '1', 10)).padStart(2, '0');
    return `${y}-${mo}-${d}`;
  }

  // (4) 相对日期（注意「大后天」需先于「后天」判断）
  if (/大后天/.test(text)) return shiftLocalDays(3);
  if (/后天/.test(text)) return shiftLocalDays(2);
  if (/明天|明日/.test(text)) return shiftLocalDays(1);
  if (/今天|今日/.test(text)) return shiftLocalDays(0);

  // (5) 星期：「这周六」「下周六」「周六」「星期日」「礼拜天」
  const wm = text.match(/(下+个?|这|本)?\s*(?:周|星期|礼拜)\s*([一二三四五六日天七])/);
  if (wm) {
    const prefix = wm[1] ?? '';
    const weekChar = wm[2] ?? '';
    return resolveWeekday(weekChar, prefix);
  }

  return null;
}

// ============================================================
// 3) 出发时间解析
// ============================================================

/**
 * 解析出发时间（HH:mm）。
 * 支持「9:30」「上午9点」「下午3点半」「中午12点」「晚上8点」。
 * @param text 文本
 * @returns "HH:mm" 或 null
 */
export function parseDepartTime(text: string): string | null {
  text=text.split(/[，,。；;\n]/).filter(clause=>!/关门|闭馆|开门|开放|营业|演出|到达|抵达|结束|末班|首班/.test(clause)||/出发|启程|出门/.test(clause)).join('，');
  const colon = text.match(/(\d{1,2})\s*[:：]\s*(\d{2})/);
  if (colon) {
    const hh = Number.parseInt(colon[1] ?? '0', 10);
    const mi = Number.parseInt(colon[2] ?? '0', 10);
    return `${String(hh).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
  }
  const dot = text.match(/(上午|下午|中午|早上|晚上|凌晨)?\s*(\d{1,2}|[一二两三四五六七八九十]+)\s*[点时](?:半|(\d{1,2})\s*分?)?/);
  if (dot) {
    let hh = parseAnyNumber(dot[2] ?? '0') ?? 0;
    const period = dot[1] ?? '';
    if ((period === '下午' || period === '晚上') && hh < 12) hh += 12;
    if (period === '中午' && hh < 11) hh += 12;
    const mi = dot[3] ? Number.parseInt(dot[3], 10) : (/半/.test(dot[0]) ? 30 : 0);
    return `${String(hh).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
  }
  return null;
}

// ============================================================
// 4) 时长解析
// ============================================================

/**
 * 解析时长（返回分钟）。
 * 支持「6个小时」「3 小时 30 分」「90分钟」「半天」「一整天」。
 * @param text 文本
 * @returns 分钟数或 null
 */
export function parseDurationMinutes(text: string): number | null {
  const hm = text.match(
    new RegExp(`(\\d+(?:\\.\\d+)?|${CN_NUM_RE})\\s*个?\\s*小时\\s*(?:(\\d+|${CN_NUM_RE})\\s*分(?:钟)?)?`)
  );
  if (hm) {
    const hours = parseAnyNumber(hm[1] ?? '') ?? 0;
    const mins = hm[2] ? (parseAnyNumber(hm[2]) ?? 0) : 0;
    return Math.round(hours * 60 + mins);
  }
  const mm = text.match(new RegExp(`(\\d+|${CN_NUM_RE})\\s*分钟`));
  if (mm) return parseAnyNumber(mm[1] ?? '');
  if (/半天/.test(text)) return 240;
  if (/一整天|全天|一天/.test(text)) return 480;
  return null;
}

// ============================================================
// 5) 人数解析（显式数字 / 关系词推断）
// ============================================================

/**
 * 解析同行人数。
 * 优先级：显式人数（3个人 / 我们5人 / 两个人）> 家庭（一家三口）> 关系词/自指推断。
 * 关系推断：情侣/男女朋友/对象/爱人/伴侣 → 2；一个人/独自/自己去 → 1。
 * 未提及则返回 null（不臆造）。
 * @param text 文本
 * @returns 人数或 null
 */
export function parsePartySize(text: string): number | null {
  text=text.replace(/情侣路(?:线)?/g,'');
  // (1) 显式人数：「3个人」「我们5人」「两个人」「2 位」
  const explicit = text.match(new RegExp(`(\\d+|${CN_NUM_RE})\\s*(?:个|位|名)?\\s*人`));
  if (explicit) {
    const n = parseAnyNumber(explicit[1] ?? '');
    if (n !== null && n >= 1 && n <= 100) return Math.round(n);
  }

  // (2) 家庭：「一家三口 / 一家四口」
  const family = text.match(new RegExp(`一家\\s*(\\d+|${CN_NUM_RE})\\s*口`));
  if (family) {
    const n = parseAnyNumber(family[1] ?? '');
    if (n !== null && n >= 2 && n <= 12) return Math.round(n);
  }

  // (3) 自指 / 独行：「一个人 / 独自 / 自己去」
  if (/一个人|独自|自己去|单独|就我自己|就我一人/.test(text)) return 1;

  // (4) 伴侣 / 双人：「和女朋友 / 和对象 / 情侣 / 两人」
  if (/情侣|和女朋友|和男朋友|和对象|和老婆|和老公|和爱人|和伴侣|两人|俩人|二位|我俩/.test(text)) {
    return 2;
  }

  return null;
}

// ============================================================
// 6) 预算解析（金额 + 口径）
// ============================================================

/**
 * 解析预算金额（元）与口径。
 * - 明确「人均/每人」→ PER_PERSON；明确「总共/一共/合计」→ PER_GROUP；
 * - **未明确时默认 PER_GROUP**：这是**产品默认值假设**（非用户明确数字）——
 *   对「预算 200 块」这类未限定口径的表述，按总额理解更保守（避免把总额误当人均而超支）；
 *   当同行 1 人时二者等价，故该默认无副作用。
 * @param text 文本
 * @returns { amount, scope } 或 null（完全未提及预算时返回 null，不臆造）
 */
export function parseBudget(text: string): { amount: number; scope: 'PER_PERSON' | 'PER_GROUP' } | null {
  text=text.split(/[，,。；;\n]/).filter(clause=>!/票价|门票|车费|打车|出租|收费|价格|租赁/.test(clause)||/预算|最多花|总共花|花费上限/.test(clause)).join('，');
  const perPerson = text.match(new RegExp(`(?:人均|每人)\\s*(\\d+(?:\\.\\d+)?|${CN_NUM_RE})`));
  const perGroup = text.match(new RegExp(`(?:总共|一共|合计|总预算|预算总额)\\s*(\\d+(?:\\.\\d+)?|${CN_NUM_RE})`));
  const budgetKw = text.match(new RegExp(`预算\\s*(?:是|大概|大约|在)?\\s*(\\d+(?:\\.\\d+)?|${CN_NUM_RE})`));
  const yuan = text.match(new RegExp(`(\\d+(?:\\.\\d+)?|${CN_NUM_RE})\\s*(?:块|元|块钱|人民币)`));

  const amountRaw = perPerson?.[1] ?? perGroup?.[1] ?? budgetKw?.[1] ?? yuan?.[1];
  if (amountRaw === undefined) return null;
  const amount = parseAnyNumber(amountRaw);
  if (amount === null || amount <= 0) return null;

  let scope: 'PER_PERSON' | 'PER_GROUP';
  if (perPerson || /人均|每人/.test(text)) scope = 'PER_PERSON';
  else if (perGroup || /总共|一共|合计|总预算|预算总额/.test(text)) scope = 'PER_GROUP';
  else scope = 'PER_GROUP'; // 产品默认值假设（见函数注释）

  return { amount: Math.round(amount), scope };
}

// ============================================================
// 7) 步行上限解析（显式 + 模糊表达默认值）
// ============================================================

/** 「少走路」类模糊表达 → 默认步行上限（米）。 */
const WALK_LIMIT_FUZZY_SMALL = 3000;

/**
 * 解析步行上限（米）。
 * - 显式：「步行不超过5公里」「走 3 公里以内」「最多走 5000 米」（公里→米换算）；
 * - 模糊：「走路别太多 / 不想走太多 / 少走路 / 腿脚不好」→ **默认 3000 米**
 *   （⚠️ 这是**产品默认值假设**，不是用户给出的具体数字；经保守取值以免行程过累）；
 * - 「不介意走路 / 喜欢走路 / 随便走」→ 视为无强约束，返回 null（不写入）。
 * @param text 文本
 * @returns 米数或 null
 */
export function parseWalkLimitMeters(text: string): number | null {
  text=text.split(/[，,。；;\n]/).filter(clause=>!/距离|路程|骑行|骑车|开车|打车|海拔|半径/.test(clause)||/步行|走路|最多走|走.{0,6}(?:上限|不超过)/.test(clause)).join('，');
  const km = text.match(/(\d+(?:\.\d+)?)\s*(?:公里|千米|km|KM)/);
  if (km) return Math.round(Number.parseFloat(km[1] ?? '0') * 1000);
  const m = text.match(/(\d+)\s*米/);
  if (m) return Number.parseInt(m[1] ?? '0', 10);

  // 模糊「想少走」→ 产品默认值
  if (/别太多|不要太多|不想走太多|不想多走|少走|尽量少走|腿脚不好|走不动|别走太多|不要走太多|走不了太多|省点力气/.test(text)) {
    return WALK_LIMIT_FUZZY_SMALL;
  }
  // 模糊「能走」→ 视为无强约束
  if (/不介意走|喜欢走|爱走|随便走|无所谓|多走点|走多点|没问题|能走/.test(text)) {
    return null;
  }
  return null;
}

// ============================================================
// 8) 景点匹配（别名 + 名称包含，用于必去/不去）
// ============================================================

/** 可去除的城市/地域前缀（用于生成「名称包含」用的核心别名）。 */
const CITY_PREFIXES = ['珠海市', '珠海', '广东省', '广东', '粤港澳'];

/**
 * 显式别名表（口语简称 → 景点全名）。
 *
 * 说明：这里是**人工维护的白名单**，仅收录确有对应景点、且在珠海场景中稳定出现的口语简称。
 * 其作用是**收紧**匹配（只有表内简称才被识别），而不是放宽——**严禁**用编辑距离 / 任意子序列 /
 * 单字匹配来「猜」景点，否则会产生幻觉匹配（把不存在的词硬指到某个景点）。
 * 仅当对应景点确实存在于景点库时该别名才生效。
 */
const EXPLICIT_ALIASES: Readonly<Record<string, string>> = {
  渔女: '珠海渔女',
  日月贝: '珠海大剧院（日月贝）',
  大剧院: '珠海大剧院（日月贝）',
  博物馆: '珠海博物馆',
  规划馆: '珠海规划展览馆',
  规划展览馆: '珠海规划展览馆',
  野狸岛: '野狸岛',
  圆明新园: '圆明新园',
};

/**
 * 生成景点名别名集合：全名 + 括号主名/内名 + 去城市前缀后的核心名（含其括号拆分）。
 * 例：「珠海大剧院（日月贝）」→ {全名, 珠海大剧院, 日月贝, 大剧院}；
 *     「珠海博物馆」→ {珠海博物馆, 博物馆}；「珠海渔女」→ {珠海渔女, 渔女}。
 * @param name 景点全名
 * @returns 别名列表
 */
function buildAliases(name: string): string[] {
  const set = new Set<string>();
  const add = (s: string): void => {
    const t = s.trim();
    if (t.length >= 2) set.add(t);
  };
  const addWithParen = (n: string): void => {
    add(n);
    const paren = n.match(/^(.*?)[（(](.+?)[）)]$/);
    if (paren) {
      add(paren[1] ?? '');
      add(paren[2] ?? '');
    }
  };
  addWithParen(name);
  for (const prefix of CITY_PREFIXES) {
    if (name.startsWith(prefix) && name.length > prefix.length + 1) {
      addWithParen(name.slice(prefix.length));
      break; // 仅去一层前缀
    }
  }
  return [...set];
}

/** 已编译的景点别名索引（一次构建，多次匹配）。 */
interface AttractionIndex {
  /** 景点本体。 */
  attraction: Attraction;
  /** 别名集合。 */
  aliases: string[];
}

/**
 * 预编译景点别名索引。
 * @param attractions 全部景点
 * @returns 索引数组
 */
function buildAttractionIndex(attractions: Attraction[]): AttractionIndex[] {
  return attractions.map((a) => ({ attraction: a, aliases: buildAliases(a.name) }));
}

/**
 * 完整提及词匹配：不能把完整名称内部的短名或通用后缀当作另一个地点。
 * 别名来源：① 由景点名派生的别名；② **显式别名表**（仅当对应景点存在时生效）。
 * @param clause 子句
 * @param index 景点索引
 * @returns 命中的景点名（全名）列表
 */
function matchByAlias(clause: string, index: AttractionIndex[]): string[] {
  const hits: string[] = [];
  for (const token of extractMentionTokens(clause)) {
    const fullName = index.find(({ attraction }) => attraction.name === token);
    if (fullName) { hits.push(fullName.attraction.name); continue; }
    for (const { attraction, aliases } of index) {
      if (aliases.includes(token) || EXPLICIT_ALIASES[token] === attraction.name) hits.push(attraction.name);
    }
  }
  return hits;
}

/**
 * 判断某个「提及词」是否能在景点库中找到对应景点（用于识别未匹配词）。
 * 命中条件（**只接受有意义的重叠**）：
 *   - 词 === 景点全名；或
 *   - 词 ∈ 该景点的派生别名；或
 *   - 词 ∈ 显式别名表（且目标景点存在）。
 * **禁止**：单字（长度 < 2）、编辑距离、任意子序列匹配——这些会产生幻觉匹配。
 * @param token 提及词
 * @param index 景点索引
 * @returns 是否存在对应景点
 */
function isMentionMatched(token: string, index: AttractionIndex[]): boolean {
  if (token.length < 2) return false;
  const knownNames = new Set(index.map(({ attraction }) => attraction.name));
  if (knownNames.has(token)) return true;
  if (EXPLICIT_ALIASES[token] !== undefined && knownNames.has(EXPLICIT_ALIASES[token] as string)) return true;
  for (const { attraction, aliases } of index) {
    if (aliases.includes(token)) return true;
  }
  return false;
}

/**
 * 反向匹配（名称包含）：从子句抽取「提及词」，若某景点名包含该词（且词长 ≥ 2）则命中。
 * 用于把用户口语简称（如「博物馆」→「珠海博物馆」、「渔女」→「珠海渔女」）映射到景点。
 * @param clause 子句
 * @param index 景点索引
 * @returns 命中的景点名（全名）列表
 */
function matchByContainment(clause: string, index: AttractionIndex[]): string[] {
  const tokens = extractMentionTokens(clause);
  if (tokens.length === 0) return [];
  const hits: string[] = [];
  for (const { attraction, aliases } of index) {
    if (tokens.some((t) => t.length >= 2 && (aliases.includes(t) || EXPLICIT_ALIASES[t] === attraction.name))) hits.push(attraction.name);
  }
  return hits;
}

/** 意向动词（抽取其后的「提及词」）。 */
const INTENT_VERBS = '必去|一定要去|必须去|想去|要看|想看|打卡|游览|参观|逛逛|逛|去|到|前往|排除|避开';
/** 否定动词（抽取其前的「提及词」）。 */
const NEG_VERBS = '不想去|不要去|别去|不用去|不去|排除|避开|免了|就不去了|我就不去了';
/** Explicit withdrawal removes a must requirement; it does not add an avoidance. */
export const MUST_WITHDRAWAL = /不再(?:想)?去|不打算去/;

/**
 * 从句中抽取「景点提及词」（用于反向包含匹配）。
 * 先取意向动词之后、否定动词之前的片段，再按连接词切分，得到候选名。
 * @param clause 子句
 * @returns 候选词列表
 */
export function extractMentionTokens(clause: string): string[] {
  const raw: string[] = [];
  const replacement = clause.match(/(?:必去|不去)(?:清单|景点|要求)?(?:改成|改为|换成|设为)[\s:：]*(.+)/);
  const cancellation = clause.match(/(?:取消|删除|移除)[\s:：]*(.+?)\s*(?:的)?(?:必去|不去|排除)(?:要求|清单)?(?:了|吧)?$/);
  if (replacement?.[1]) raw.push(replacement[1]);
  else if (cancellation?.[1]) raw.push(cancellation[1]);
  else {
    for (const m of clause.matchAll(new RegExp(`(?:${INTENT_VERBS})[\\s:：]*([\\u4e00-\\u9fa5A-Za-z0-9·（）()、\\s]{2,128})`, 'g'))) {
      if (m[1]) raw.push(m[1]);
    }
    for (const m of clause.matchAll(new RegExp(`([\\u4e00-\\u9fa5A-Za-z0-9·（）()、\\s]{2,128}?)\\s*(?:${NEG_VERBS})`, 'g'))) {
      if (m[1]) raw.push(m[1]);
    }
  }
  const tokens: string[] = [];
  for (const piece of raw) {
    for (const seg of piece.split(/[和与跟及]|还有|、|，|,|。|；|;|\s/)) {
      // 去掉首尾动作词（如「想去看博物馆」→「博物馆」、「情侣路玩」→「情侣路」），提高与景点名的可比性
      const t = seg.trim().replace(/^[去到来往看逛]+/, '').replace(/(?:的必去要求|的要求|了|吧|呢|看看|游玩|玩|看|逛|走|吃|喝|去|到|来)+$/, '');
      if (t.length >= 2) tokens.push(t);
    }
  }
  return [...new Set(tokens)];
}

/**
 * 数组去重。
 * @param list 字符串数组
 * @returns 去重后的数组
 */
function uniqueNames(list: string[]): string[] {
  return [...new Set(list)];
}

// ============================================================
// 主入口：规则引擎抽取
// ============================================================

/**
 * 规则引擎抽取（关键词 + 正则槽位 + 中文语义规则）。
 *
 * 抽取顺序固定（避免互相覆盖）：时长 → 步行 → 预算 → 人数 → 出发时间 → 日期 → 景点 → 起终点 → 宠物。
 * 用户未提及的字段一律不写（不臆造）。
 * @param text 用户输入
 * @param attractions 全部景点（用于名称匹配）
 * @returns 抽取到的部分字段
 */
export function extractByRules(text: string, attractions: Attraction[]): PartialPreferenceFields {
  const out: PartialPreferenceFields = {};
  // Place entities are not scalar evidence (e.g. 情侣路线 does not mean two travelers).
  let scalarText=text;
  for(const a of [...attractions].sort((a,b)=>b.name.length-a.name.length)) scalarText=scalarText.split(a.name).join(' ');

  const duration = parseDurationMinutes(scalarText);
  if (duration !== null) out.durationLimit = duration;

  const walk = parseWalkLimitMeters(scalarText);
  if (walk !== null) out.walkLimit = walk;

  const budget = parseBudget(scalarText);
  if (budget) {
    out.budgetAmount = budget.amount;
    out.budgetScope = budget.scope;
  }

  const party = parsePartySize(scalarText);
  if (party !== null) out.partySize = party;

  const depart = parseDepartTime(scalarText);
  if (depart !== null) out.departTime = depart;

  const date = parseTripDate(scalarText);
  if (date !== null) out.tripDate = date;

  // 必去 / 不去：按标点切分子句，逐句判定（支持「必去A和B」「不去C」）
  const index = buildAttractionIndex(attractions);
  const must: string[] = [];
  const avoid: string[] = [];
  const unmatchedMust: string[] = [];
  const unmatchedAvoid: string[] = [];
  const clauses = text.split(/[，,。；;\n]/);
  for (const clause of clauses) {
    if (MUST_WITHDRAWAL.test(clause)) continue;
    if (/(取消|清空|清除|移除|删除)/.test(clause) && /必去|不去|要求|清单/.test(clause)) continue;
    const names = uniqueNames([
      ...matchByAlias(clause, index),
      ...matchByContainment(clause, index),
    ]);
    const isAvoid = new RegExp(NEG_VERBS).test(clause);
    // 「想去」是「不想去」的子串，故用负向先行排除否定式，避免把「不想去X」误判成必去
    const isMust = /必去|一定要去|必须去|(?<!不)想去|想看|要看|打卡/.test(clause);
    if (!isMust && !isAvoid) continue; // 仅在意向子句中处理，避免噪声

    if (isAvoid) {
      avoid.push(...names);
    } else if (isMust) {
      must.push(...names);
    }

    // 未匹配的提及词：**不静默丢弃**，交由上层追问用户（见 slot-filling）。
    const mentions = extractMentionTokens(clause);
    const unmatched = mentions.filter((t) => !isMentionMatched(t, index));
    if (unmatched.length > 0) {
      if (isAvoid && !isMust) unmatchedAvoid.push(...unmatched);
      else if (isMust) unmatchedMust.push(...unmatched);
    }
  }
  if (must.length > 0) out.mustVisit = uniqueNames(must);
  if (avoid.length > 0) out.avoidVisit = uniqueNames(avoid);
  if (unmatchedMust.length > 0) out.unmatchedMustVisit = uniqueNames(unmatchedMust);
  if (unmatchedAvoid.length > 0) out.unmatchedAvoidVisit = uniqueNames(unmatchedAvoid);

  // 起终点
  const originM =
    text.match(/从\s*([\u4e00-\u9fa5A-Za-z]{2,8}?)\s*(?:出发|开始|启程|走)/) ??
    text.match(/起点[是为]?\s*([\u4e00-\u9fa5A-Za-z]{2,8})/);
  if (originM) out.origin = originM[1];
  const destM = text.match(/(?:终点|目的地)(?:改成|改为|换成|设为|是|为)?\s*([\u4e00-\u9fa5A-Za-z]{2,20})/) ??
    text.match(/(?:最后|最终)(?:到|去|在|前往)\s*([\u4e00-\u9fa5A-Za-z]{2,20})/) ??
    text.match(/(?:出发|启程)\s*(?:到|去|前往)\s*([\u4e00-\u9fa5A-Za-z]{2,20})/) ??
    text.match(/(?:到|在)\s*([\u4e00-\u9fa5A-Za-z]{2,20}?)\s*(?:结束|收尾)/);
  if (destM) out.destination = destM[1]?.replace(/(?:游玩|玩|结束|收尾).*$/, '');

  // 宠物
  if (/宠物|带狗|带猫|遛狗/.test(text)) {
    out.petNeed = !/不带宠物|不带狗|不带猫/.test(text);
  }

  return out;
}

/** Known full names or explicitly maintained aliases only, for scoped intent edits. */
export function findKnownAttractions(text: string, attractions: Attraction[]): string[] {
  return [...new Set(matchByAlias(text, buildAttractionIndex(attractions)))];
}
