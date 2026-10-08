package com.askway.app.guide

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * TriggerEngine 单元测试（JVM，无 Android 依赖）。
 *
 * 覆盖「三重防误触 + 已播过滤 + 相邻串播抑制」的全部判定分支，
 * 用于在无真实 GPS 的情况下，确定性地证明到点讲解触发规则符合 PRD §E-2 / 设计 §8-T05。
 */
class TriggerEngineTest {

    // 与 seed 行程一致的真实坐标（GCJ-02，来自 GET /api/trips/latest）。
    private val zs001 = TriggerEngine.Target("A1", "珠海渔女", 22.2654, 113.5747, 300.0)
    private val zs004 = TriggerEngine.Target("A4", "珠海大剧院（日月贝）", 22.2748, 113.5720, 300.0)
    private val zs005 = TriggerEngine.Target("A5", "野狸岛", 22.2755, 113.5733, 300.0)
    private val targets = listOf(zs001, zs004, zs005)

    /** 1) 距离阈值：远离所有景点 → 不触发，且提示「不在半径内」。 */
    @Test
    fun farAway_fromAllSpots_doesNotTrigger() {
        val engine = TriggerEngine()
        val d = engine.observe(22.1000, 113.9000, targets, emptySet(), emptyMap(), 0L)
        assertNull(d.triggerActivityId)
        assertTrue("应提示不在半径内，实际：${d.reason}", d.reason.contains("不在任何"))
    }

    /** 2) 连续 N 次确认：1/3 → 2/3 → 3/3 才触发。 */
    @Test
    fun consecutiveHits_requiresThreeHits() {
        val engine = TriggerEngine()
        val d1 = engine.observe(22.2654, 113.5747, targets, emptySet(), emptyMap(), 0L)
        assertNull(d1.triggerActivityId)
        assertTrue("第 1 次应为 1/3，实际：${d1.reason}", d1.reason.contains("1/3"))

        val d2 = engine.observe(22.2654, 113.5748, targets, emptySet(), emptyMap(), 0L)
        assertNull(d2.triggerActivityId)
        assertTrue("第 2 次应为 2/3，实际：${d2.reason}", d2.reason.contains("2/3"))

        val d3 = engine.observe(22.2654, 113.5747, targets, emptySet(), emptyMap(), 0L)
        assertEquals("A1", d3.triggerActivityId)
        assertEquals("珠海渔女", d3.triggerName)
        assertTrue("触发原因应可读，实际：${d3.reason}", d3.reason.contains("触发讲解"))
    }

    /** 3) 已播过滤：已播景点不再自动触发。 */
    @Test
    fun playedSpot_isFiltered() {
        val engine = TriggerEngine()
        repeat(3) {
            val d = engine.observe(22.2654, 113.5748, targets, setOf("A1"), emptyMap(), 0L)
            assertNull(d.triggerActivityId)
            assertTrue("应提示已播过，实际：${d.reason}", d.reason.contains("已播过"))
        }
    }

    /** 4) 冷却期过滤：冷却截止时间未到 → 不触发，并提示剩余秒数。 */
    @Test
    fun cooldownActive_isFiltered() {
        val engine = TriggerEngine()
        val future = 600_000L
        repeat(3) {
            val d = engine.observe(22.2654, 113.5748, targets, emptySet(), mapOf("A1" to future), 0L)
            assertNull(d.triggerActivityId)
            assertTrue("应提示冷却中，实际：${d.reason}", d.reason.contains("冷却"))
        }
        // 冷却到期后可再次触发（已播集合为空）
        val after = future + 1
        engine.observe(22.2654, 113.5747, targets, emptySet(), emptyMap(), after)
        engine.observe(22.2654, 113.5748, targets, emptySet(), emptyMap(), after)
        val d = engine.observe(22.2654, 113.5747, targets, emptySet(), emptyMap(), after)
        assertEquals("A1", d.triggerActivityId)
    }

    /** 5a) 漂移抑制：离开半径再回来 → 计数清零，重新从 1/3 计。 */
    @Test
    fun drift_leaveThenReturn_resetsCounter() {
        val engine = TriggerEngine()
        engine.observe(22.2654, 113.5747, targets, emptySet(), emptyMap(), 0L)   // 1/3
        engine.observe(22.1000, 113.9000, targets, emptySet(), emptyMap(), 0L)   // 远离 → 清零
        val back = engine.observe(22.2654, 113.5748, targets, emptySet(), emptyMap(), 0L)
        assertNull(back.triggerActivityId)
        assertTrue("回到后应重新计为 1/3，实际：${back.reason}", back.reason.contains("1/3"))
    }

    /** 5b) 相邻景点串播抑制：在两相邻景点间来回切换 → 最近景点每次变化 → 计数重置 → 永不触发。 */
    @Test
    fun adjacentSwitch_suppressesCrossBroadcast() {
        val engine = TriggerEngine()
        var everTriggered = false
        repeat(4) {
            val a = engine.observe(22.2748, 113.5720, targets, emptySet(), emptyMap(), 0L) // 近 ZS-004
            if (a.triggerActivityId != null) everTriggered = true
            assertTrue("切换后应为 1/3，实际：${a.reason}", a.reason.contains("1/3"))

            val b = engine.observe(22.2755, 113.5733, targets, emptySet(), emptyMap(), 0L) // 近 ZS-005
            if (b.triggerActivityId != null) everTriggered = true
            assertTrue("切换后应为 1/3，实际：${b.reason}", b.reason.contains("1/3"))
        }
        assertFalse("相邻景点来回切换不应串播触发", everTriggered)
    }

    /** 5b 对照组：连续停留在同一景点（最近景点不变）→ 正常触发。 */
    @Test
    fun stayAtSameSpot_consecutive_doesTrigger_control() {
        val engine = TriggerEngine()
        engine.observe(22.2748, 113.5720, targets, emptySet(), emptyMap(), 0L)
        engine.observe(22.2748, 113.5721, targets, emptySet(), emptyMap(), 0L)
        val d = engine.observe(22.2748, 113.5720, targets, emptySet(), emptyMap(), 0L)
        assertEquals("A4", d.triggerActivityId)
        assertNotNull(d.nearest)
    }

    /** 6) reset：清空连续命中状态。 */
    @Test
    fun reset_clearsHitCounters() {
        val engine = TriggerEngine()
        engine.observe(22.2654, 113.5747, targets, emptySet(), emptyMap(), 0L)
        engine.observe(22.2654, 113.5748, targets, emptySet(), emptyMap(), 0L)
        assertEquals(2, engine.hitCountOf("A1"))
        engine.reset()
        assertEquals(0, engine.hitCountOf("A1"))
    }

    /** 7) 空目标集：安全返回，不崩溃。 */
    @Test
    fun emptyTargets_isSafe() {
        val engine = TriggerEngine()
        val d = engine.observe(22.2654, 113.5747, emptyList(), emptySet(), emptyMap(), 0L)
        assertNull(d.triggerActivityId)
        assertTrue(d.reason.contains("无可触发"))
    }
}
