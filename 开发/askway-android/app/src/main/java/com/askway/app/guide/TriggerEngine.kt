package com.askway.app.guide

import com.askway.app.location.GeoUtils
import kotlin.math.roundToInt

/**
 * TriggerEngine —— 到点讲解触发判定（核心卖点，三重防误触）。
 *
 * 防误触三要素（PRD §E-2 / 设计 §8-T05）：
 *   1. **距离阈值**：当前位置须落在某景点触发半径内；
 *   2. **连续 N 次定位确认**：同一景点需连续命中 N 次才触发，抑制 GPS 漂移；
 *   3. **冷却期**：同一景点在冷却时长内不重复触发。
 * 额外过滤：
 *   4. **已播过滤**：已播过且未手动重置的景点不再自动重播；
 *   5. **相邻景点串播抑制**：当「最近的命中景点」发生切换时，重置命中计数，
 *      避免两景点边界来回漂移导致反复串播。
 *
 * 说明：本类是纯逻辑（无 Android 依赖），便于单测与在 Fragment 中直接驱动。
 *
 * @property defaultRadiusMeters 未指定半径时的默认触发半径（米）
 * @property requiredConsecutiveHits 触发所需的连续命中次数
 * @property cooldownMillis 冷却时长（毫秒）
 */
class TriggerEngine(
    private val defaultRadiusMeters: Double = 300.0,
    private val requiredConsecutiveHits: Int = 3,
    private val cooldownMillis: Long = 10 * 60 * 1000L
) {

    /** 可触发目标（对应一个 Spot 的最小投影）。 */
    data class Target(
        val activityId: String,
        val name: String,
        val lat: Double,
        val lng: Double,
        val radiusMeters: Double
    )

    /** 候选命中项（含到目标的距离）。 */
    data class Candidate(val target: Target, val distanceMeters: Double)

    /**
     * 一次判定的结果。
     *
     * @property triggerActivityId 应触发的活动 ID；null 表示不触发
     * @property triggerName 应触发景点名
     * @property reason 判定原因（可读，便于调试与展示）
     * @property nearest 距离最近的命中项（用于展示「距下一站 X 米」）
     * @property candidates 全部在半径内的命中项（按距离升序）
     */
    data class Decision(
        val triggerActivityId: String? = null,
        val triggerName: String? = null,
        val reason: String = "",
        val nearest: Candidate? = null,
        val candidates: List<Candidate> = emptyList()
    )

    /** 连续命中计数：activityId -> 计数。 */
    private val hitCounters: MutableMap<String, Int> = mutableMapOf()

    /** 上一次的最近命中景点 ID，用于「相邻切换重置」。 */
    private var lastNearestId: String? = null

    /**
     * 处理一次定位，返回判定结果。
     *
     * @param lat 当前纬度
     * @param lng 当前经度
     * @param targets 本次行程的候选目标（应仅含带坐标的站点）
     * @param played 已播活动 ID 集合
     * @param cooldownUntil activityId -> 冷却截止时间戳（毫秒）
     * @param nowMillis 当前时间戳（毫秒）
     * @return 判定结果 [Decision]
     */
    fun observe(
        lat: Double,
        lng: Double,
        targets: List<Target>,
        played: Set<String>,
        cooldownUntil: Map<String, Long>,
        nowMillis: Long
    ): Decision {
        if (targets.isEmpty()) {
            return Decision(reason = "本次行程无可触发景点")
        }

        // 1) 距离阈值过滤 + 排序（取最近）
        val candidates = targets.mapNotNull { target ->
            val distance = GeoUtils.distanceMeters(lat, lng, target.lat, target.lng)
            val radius = if (target.radiusMeters > 0) target.radiusMeters else defaultRadiusMeters
            if (distance <= radius) Candidate(target, distance) else null
        }.sortedBy { it.distanceMeters }

        if (candidates.isEmpty()) {
            // 不在任何半径内：清空计数，避免「离开又回来」被算作连续命中
            hitCounters.clear()
            lastNearestId = null
            return Decision(reason = "不在任何景点触发半径内")
        }

        val nearest = candidates.first()
        val nearestId = nearest.target.activityId

        // 2) 相邻景点切换 → 重置连续计数（抑制串播）
        if (lastNearestId != null && lastNearestId != nearestId) {
            hitCounters.clear()
        }
        lastNearestId = nearestId

        val base = Decision(nearest = nearest, candidates = candidates)

        // 3) 已播过滤
        if (played.contains(nearestId)) {
            hitCounters.remove(nearestId)
            return base.copy(reason = "「${nearest.target.name}」已播过，按防误触规则不自动重播")
        }

        // 4) 冷却期过滤
        val cooldown = cooldownUntil[nearestId] ?: 0L
        if (nowMillis < cooldown) {
            // 冷却中的位置不能计入下一轮连续确认；冷却结束后重新收集 N 个有效命中。
            hitCounters.remove(nearestId)
            val remainSec = ((cooldown - nowMillis) / 1000.0).roundToInt()
            return base.copy(reason = "「${nearest.target.name}」冷却中（剩余约 ${remainSec}s）")
        }

        // 5) 连续 N 次确认
        val hits = (hitCounters[nearestId] ?: 0) + 1
        hitCounters[nearestId] = hits
        if (hits < requiredConsecutiveHits) {
            return base.copy(reason = "命中「${nearest.target.name}」$hits/$requiredConsecutiveHits 次，待确认")
        }

        // 触发：清零该景点计数，交由上层写入已播 + 冷却
        hitCounters[nearestId] = 0
        return base.copy(
            triggerActivityId = nearestId,
            triggerName = nearest.target.name,
            reason = "连续 $requiredConsecutiveHits 次命中「${nearest.target.name}」，触发讲解"
        )
    }

    /** 清零全部状态（重新开始执行时调用）。 */
    fun reset() {
        hitCounters.clear()
        lastNearestId = null
    }

    /** 某活动当前连续命中次数（测试/展示用）。 */
    fun hitCountOf(activityId: String): Int = hitCounters[activityId] ?: 0
}
