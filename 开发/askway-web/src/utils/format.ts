/**
 * utils/format.ts —— 展示格式化辅助
 */

/**
 * ISO8601 → 墙钟时刻 "HH:mm"。
 *
 * 新行程携带 Asia/Shanghai 标记，按真实瞬间转换。旧版本缺少标记时，
 * 保留既有 UTC 墙钟语义，避免历史安排平移 8 小时。
 * @param iso ISO 时间字符串（可空）
 * @returns 形如 "09:26"；无效时返回 "--:--"
 */
export function formatClock(iso: string | null | undefined, timeZone?: 'Asia/Shanghai'): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  if (timeZone) return new Intl.DateTimeFormat('zh-CN', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * 分钟数 → 中文时长。
 * @param minutes 分钟
 * @returns 形如 "6 小时 0 分"
 */
export function formatMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} 分钟`;
  return `${h} 小时 ${m} 分`;
}

/**
 * 米 → 中文距离。
 * @param meters 米
 * @returns 形如 "5.84 km" 或 "480 m"
 */
export function formatMeters(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
  return `${Math.round(meters)} m`;
}

/**
 * 秒 → 中文耗时（分钟粒度）。
 * @param seconds 秒
 * @returns 形如 "约 26 分钟"
 */
export function formatSeconds(seconds: number): string {
  if (seconds === 0) return '0 分钟';
  const minutes = Math.max(1, Math.round(seconds / 60));
  return `约 ${minutes} 分钟`;
}

/**
 * 金额 → "¥xx"。
 * @param amount 元
 * @returns 形如 "¥0" / "¥120"
 */
export function formatMoney(amount: number): string {
  return `¥${Math.round(amount)}`;
}

/** 预算口径中文。 */
export function budgetScopeLabel(scope: string | null): string {
  if (scope === 'PER_PERSON') return '每人';
  if (scope === 'PER_GROUP') return '整单';
  return '未设定';
}
