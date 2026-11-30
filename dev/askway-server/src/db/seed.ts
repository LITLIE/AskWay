/**
 * db/seed.ts —— 种子数据：珠海 20 个景点 + 讲解文本
 *
 * 数据来源：_seed_zhuhai_notes.md（公开资料整理，待实地核验）。
 * 坐标系统：GCJ-02（近似位置，用于原型演示）。
 * 幂等：以 attraction_id 为主键 UPSERT，重复执行安全。
 */

import { seedArticles } from './experience-migration.js';
import { initDatabase, closeDatabase } from './index.js';
import { logger } from '../shared/logger.js';
import type { InfoState, VerifyStatus } from '../shared/types.js';
import {publicCoordinateRecords,publicReferenceSources} from './public-coordinates.js';

/** 种子景点定义。 */
interface SeedSpot {
  id: string;
  name: string;
  type: string;
  stay: number;
  lat: number;
  lng: number;
  openState: InfoState;
  openText: string;
  coastlineSide: string | null;
  busReachable: boolean;
  narration: string;
}

/** 珠海 20 个候选景点（情侣路—野狸岛片区）。 */
const SEED_SPOTS: SeedSpot[] = [
  { id: 'ZS-001', name: '珠海渔女', type: '地标雕塑', stay: 20, lat: 22.2654, lng: 113.5747, openState: 'KNOWN', openText: '全天开放 · 免费', coastlineSide: 'east', busReachable: true, narration: '中国首座大型海滨雕塑，1982 年潘鹤创作，通高 8.7 米，10 吨花岗岩分 70 件组合，颈戴珍珠双手高擎明珠。' },
  { id: 'ZS-002', name: '香炉湾沙滩', type: '海滩', stay: 45, lat: 22.2680, lng: 113.5712, openState: 'KNOWN', openText: '全天开放 · 免费', coastlineSide: 'east', busReachable: true, narration: '半月形海湾沙滩，2016-10 修复开放，2017 年获中国人居环境范例奖，补沙 55 万立方米。' },
  { id: 'ZS-003', name: '城市阳台', type: '观景平台', stay: 40, lat: 22.2695, lng: 113.5698, openState: 'KNOWN', openText: '全天开放 · 免费', coastlineSide: 'east', busReachable: true, narration: '总规划约 35.34 万㎡，退台式地景建筑，东望香炉湾、远眺日月贝，2019 列入珠海十件民生实事。' },
  { id: 'ZS-004', name: '珠海大剧院（日月贝）', type: '文化建筑', stay: 40, lat: 22.2748, lng: 113.5720, openState: 'KNOWN', openText: '外部全天 · 演出场次另计', coastlineSide: 'east', busReachable: true, narration: '中国唯一建在海岛上的大剧院，一大一小贝壳造型，日贝高 90 米容 1550 人，月贝高 60 米容 550 人，灵感"珠生于贝，贝生于海"。' },
  { id: 'ZS-005', name: '野狸岛', type: '海岛公园', stay: 90, lat: 22.2755, lng: 113.5733, openState: 'KNOWN', openText: '全天开放 · 免费', coastlineSide: 'east', busReachable: true, narration: '环岛散步骑行看日出日落，岛上有名亭公园，与大剧院相连。' },
  { id: 'ZS-006', name: '海滨泳场', type: '海滩', stay: 45, lat: 22.2608, lng: 113.5788, openState: 'KNOWN', openText: '全天开放 · 免费', coastlineSide: 'east', busReachable: true, narration: '城市里的海滨浴场，老珠海人记忆中的海水浴场。' },
  { id: 'ZS-007', name: '海滨公园', type: '城市公园', stay: 50, lat: 22.2604, lng: 113.5779, openState: 'KNOWN', openText: '全天开放 · 免费', coastlineSide: 'east', busReachable: true, narration: '山海之景浑然一体，园内设游乐场。' },
  { id: 'ZS-008', name: '海天公园', type: '城市公园', stay: 60, lat: 22.2765, lng: 113.5645, openState: 'KNOWN', openText: '全天开放 · 免费', coastlineSide: 'east', busReachable: true, narration: '2020-09-28 改造后全面开放，占地约 14.4 万㎡，中央 4 万余㎡海景大草坪为珠海最大；园内 4 棵百年古树（两棵菩提逾 300 年）。' },
  { id: 'ZS-009', name: '海天公园沙滩', type: '海滩', stay: 40, lat: 22.2758, lng: 113.5652, openState: 'KNOWN', openText: '全天开放 · 免费', coastlineSide: 'east', busReachable: true, narration: '沙滩总长约 1 公里，Z 字形栈道延伸入海，可 360° 看山、城、海。' },
  { id: 'ZS-010', name: '景山公园', type: '山体公园', stay: 90, lat: 22.2570, lng: 113.5813, openState: 'KNOWN', openText: '索道 8:30–17:30 · 园区免费/索道另计', coastlineSide: null, busReachable: true, narration: '坐索道登顶俯瞰山海风光，观珠海全景与澳门方向。' },
  { id: 'ZS-011', name: '珠海博物馆', type: '博物馆', stay: 60, lat: 22.2790, lng: 113.5590, openState: 'KNOWN', openText: '周二至周日 9:00–17:00 · 免费', coastlineSide: null, busReachable: true, narration: '古典风格地标建筑，展示珠海地方历史与文化。' },
  { id: 'ZS-012', name: '珠海规划展览馆', type: '展馆', stay: 45, lat: 22.2795, lng: 113.5585, openState: 'KNOWN', openText: '周二至周日 9:00–17:00 · 免费', coastlineSide: null, busReachable: true, narration: '展示城市发展历程与规划蓝图。' },
  { id: 'ZS-013', name: '菱角咀慢行系统', type: '滨海步道', stay: 30, lat: 22.2700, lng: 113.5680, openState: 'KNOWN', openText: '全天开放 · 免费', coastlineSide: 'east', busReachable: false, narration: '近年提升的滨海慢行节点，散步体验佳。' },
  { id: 'ZS-014', name: '爱情邮局（城市客厅）', type: '特色打卡', stay: 20, lat: 22.2620, lng: 113.5760, openState: 'UNKNOWN', openText: '营业时间以现场为准 · 免费', coastlineSide: 'east', busReachable: true, narration: '情侣中路灯塔旁，浪漫主题打卡点。' },
  { id: 'ZS-015', name: '香山公园', type: '山体公园', stay: 60, lat: 22.2710, lng: 113.5505, openState: 'KNOWN', openText: '全天开放 · 免费', coastlineSide: null, busReachable: true, narration: '城区内的山地公园，林木茂密。' },
  { id: 'ZS-016', name: '圆明新园', type: '文化园林', stay: 120, lat: 22.2545, lng: 113.5430, openState: 'KNOWN', openText: '9:00–17:30 · 园区免费/演出另计', coastlineSide: null, busReachable: true, narration: '1:1 比例复建圆明园部分景群，含宫廷演艺。' },
  { id: 'ZS-017', name: '九洲港', type: '交通枢纽/观景', stay: 30, lat: 22.2430, lng: 113.5880, openState: 'KNOWN', openText: '全天 · 免费', coastlineSide: 'east', busReachable: true, narration: '连接海内外的桥梁与枢纽，可乘船海上看港珠澳大桥。' },
  { id: 'ZS-018', name: '珠海观光巴士（情侣路线）', type: '交通体验', stay: 60, lat: 22.2705, lng: 113.5700, openState: 'UNKNOWN', openText: '班次以运营方为准 · 1 日票约 20 元', coastlineSide: 'east', busReachable: true, narration: '串联情侣路沿线主要景点，适合快速概览。' },
  { id: 'ZS-019', name: '唐家湾古镇', type: '历史街区', stay: 120, lat: 22.3660, lng: 113.5980, openState: 'KNOWN', openText: '全天开放 · 免费', coastlineSide: null, busReachable: true, narration: '香山侨乡与岭南古建，人文慢游。' },
  { id: 'ZS-020', name: '港珠澳大桥观景点', type: '工程地标', stay: 40, lat: 22.2400, lng: 113.5850, openState: 'KNOWN', openText: '全天 · 免费', coastlineSide: 'east', busReachable: true, narration: '世界最长跨海大桥，可远眺或游船观赏（游船需预约）。' },
];

/**
 * 执行种子写入（UPSERT，幂等）。
 */
export function runSeed(): void {
  const db = initDatabase();
  const verifyStatus: VerifyStatus = 'UNVERIFIED'; // 待实地核验
  const sourceRefs = JSON.stringify(['公开资料整理', '待实地核验']);

  const upsertAttraction = db.prepare(`
    INSERT INTO ATTRACTION (
      attraction_id, name, type, lat, lng, coord_system, stay_duration_min,
      open_info, fee_info, coastline_side, shade_nearby, safety_note,
      bus_reachable, bus_schedule, verify_status, source_refs
    ) VALUES (
      @attractionId, @name, @type, @lat, @lng, 'GCJ02', @stay,
      @openInfo, @feeInfo, @coastlineSide, @shadeNearby, @safetyNote,
      @busReachable, @busSchedule, @verifyStatus, @sourceRefs
    )
    ON CONFLICT(attraction_id) DO NOTHING
  `);

  const upsertGuide = db.prepare(`
    INSERT INTO GUIDE_CONTENT (
      content_id, attraction_id, text, audio_url, trigger_radius, source_refs
    ) VALUES (
      @contentId, @attractionId, @text, @audioUrl, @triggerRadius, @sourceRefs
    )
    ON CONFLICT(content_id) DO NOTHING
  `);

  const tx = db.transaction((spots: SeedSpot[]) => {
    for (const spot of spots) {
      const reference=publicCoordinateRecords.find(r=>r.attractionId===spot.id);
      upsertAttraction.run({
        attractionId: spot.id,
        name: spot.name,
        type: spot.type,
        lat: reference?.convertedReference.lat??spot.lat,
        lng: reference?.convertedReference.lng??spot.lng,
        stay: spot.stay,
        openInfo: JSON.stringify({ state: spot.openState, text: spot.openText }),
        feeInfo: JSON.stringify({ state: 'UNKNOWN', amount: 0, text: '收费规则尚未核验，暂未计入未知费用，不代表免费' }),
        coastlineSide: spot.coastlineSide,
        shadeNearby: 0,
        safetyNote: '现场开放、遮阴、交通与安全情况尚待核验',
        busReachable: spot.busReachable ? 1 : 0,
        busSchedule: JSON.stringify({ known: false, text: '班次以运营方为准' }),
        verifyStatus,
        sourceRefs:reference?JSON.stringify(publicReferenceSources(reference)):sourceRefs,
      });
      upsertGuide.run({
        contentId: `GC-${spot.id}`,
        attractionId: spot.id,
        text: spot.narration,
        audioUrl: `/audio/${spot.id}.mp3`,
        triggerRadius: 300,
        sourceRefs,
      });
    }
  });

  tx(SEED_SPOTS);
  seedArticles(db);
  logger.info(`种子写入完成：${SEED_SPOTS.length} 个景点 + ${SEED_SPOTS.length} 条讲解`);
}

// 直接运行时执行
const isMain = process.argv[1]?.replace(/\\/g, '/').endsWith('seed.ts') === true;
if (isMain) {
  runSeed();
  closeDatabase();
}
