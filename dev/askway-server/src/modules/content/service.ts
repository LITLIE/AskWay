/**
 * modules/content/service.ts —— 景点内容服务
 *
 * 职责（系统设计 §2.2 / §9-T02）：
 *   - 景点（ATTRACTION）查询
 *   - 讲解内容（GUIDE_CONTENT）查询与音频 URL
 *
 * 合规：仅读写**自有数据**，不涉及任何高德字段。
 */

import { getDb } from '../../db/index.js';
import type { Attraction, GuideContent, InfoState, VerifyStatus } from '../../shared/types.js';
import {coordinateReference} from '../../db/public-coordinates.js';

/** ATTRACTION 表行结构。 */
interface AttractionRow {
  attraction_id: string;
  name: string;
  type: string | null;
  lat: number;
  lng: number;
  coord_system: string;
  stay_duration_min: number;
  open_info: string;
  fee_info: string;
  coastline_side: string | null;
  shade_nearby: number;
  safety_note: string;
  bus_reachable: number;
  bus_schedule: string;
  verify_status: string;
  pet_policy: string;
  source_refs: string;
}

/** GUIDE_CONTENT 表行结构。 */
interface GuideRow {
  content_id: string;
  attraction_id: string;
  text: string;
  audio_url: string;
  trigger_radius: number;
  source_refs: string;
}

/**
 * 数据库行 → 领域 Attraction。
 * @param row ATTRACTION 行
 * @returns Attraction
 */
function toAttraction(row: AttractionRow): Attraction {
  const sources=JSON.parse(row.source_refs) as string[];
  const feeInfo = JSON.parse(row.fee_info) as Attraction['feeInfo'];
  if (row.verify_status !== 'VERIFIED' && feeInfo.text === '免费（以现场为准）') {
    feeInfo.state = 'UNKNOWN';
    feeInfo.text = '尚未核验收费规则；当前仅为演示估计，请出行前确认';
  }
  return {
    attractionId: row.attraction_id,
    coordinateReference:coordinateReference(row.attraction_id,row.lat,row.lng,sources),
    name: row.name,
    type: row.type,
    lat: row.lat,
    lng: row.lng,
    coordSystem: 'GCJ02',
    stayDurationMin: row.stay_duration_min,
    openInfo: JSON.parse(row.open_info) as Attraction['openInfo'],
    feeInfo,
    petPolicy: (row.pet_policy || 'UNKNOWN') as Attraction['petPolicy'],
    coastlineSide: row.coastline_side,
    shadeNearby: row.shade_nearby === 1,
    safetyNote: row.safety_note,
    busReachable: row.bus_reachable === 1,
    busSchedule: JSON.parse(row.bus_schedule) as { known: boolean; text: string },
    verifyStatus: row.verify_status as VerifyStatus,
    sourceRefs: sources,
  };
}

/**
 * 数据库行 → 领域 GuideContent。
 * @param row GUIDE_CONTENT 行
 * @returns GuideContent
 */
function toGuide(row: GuideRow): GuideContent {
  return {
    contentId: row.content_id,
    attractionId: row.attraction_id,
    text: row.text,
    audioUrl: row.audio_url,
    triggerRadius: row.trigger_radius,
    sourceRefs: JSON.parse(row.source_refs) as string[],
  };
}

/**
 * 列出全部景点。
 * @returns 景点列表（按 attraction_id 升序）
 */
export function listAttractions(): Attraction[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM ATTRACTION ORDER BY attraction_id ASC')
    .all() as AttractionRow[];
  return rows.map(toAttraction);
}

/**
 * 按 ID 查询景点。
 * @param attractionId 景点 ID
 * @returns Attraction 或 null
 */
export function getAttraction(attractionId: string): Attraction | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM ATTRACTION WHERE attraction_id = ?')
    .get(attractionId) as AttractionRow | undefined;
  return row ? toAttraction(row) : null;
}

/**
 * 列出讲解内容。
 * @param attractionId 可选：仅取某景点的讲解
 * @returns 讲解列表
 */
export function listGuides(attractionId?: string): GuideContent[] {
  const db = getDb();
  if (attractionId) {
    const rows = db
      .prepare('SELECT * FROM GUIDE_CONTENT WHERE attraction_id = ?')
      .all(attractionId) as GuideRow[];
    return rows.map(toGuide);
  }
  const rows = db
    .prepare('SELECT * FROM GUIDE_CONTENT ORDER BY attraction_id ASC')
    .all() as GuideRow[];
  return rows.map(toGuide);
}

/**
 * 取某景点的讲解内容。
 * @param attractionId 景点 ID
 * @returns GuideContent 或 null
 */
export function getGuide(attractionId: string): GuideContent | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM GUIDE_CONTENT WHERE attraction_id = ? LIMIT 1')
    .get(attractionId) as GuideRow | undefined;
  return row ? toGuide(row) : null;
}
