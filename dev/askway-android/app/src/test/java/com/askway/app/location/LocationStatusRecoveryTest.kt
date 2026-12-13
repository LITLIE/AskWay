package com.askway.app.location

import com.askway.app.testing.ManualCallbackScheduler
import org.junit.Assert.*
import org.junit.Test

/** Same typed controller events and status owners used by TripDetail and the route editor. */
class LocationStatusRecoveryTest {
    private class Session {
        var now=100_000L; var tripText=""; var editorText=""
        val trip=LocationStatusOwner { tripText=it }; val editor=LocationStatusOwner { editorText=it }
        val scheduler=ManualCallbackScheduler { now }
        lateinit var emit: (LocationFix)->Unit; lateinit var fail: (String)->Unit
        private val source=object : ForegroundLocationController.Source {
            override fun start(onFix: (LocationFix)->Unit,onFailure: (String)->Unit) { emit=onFix; fail=onFailure }
            override fun stop() = Unit
        }
        val controller=ForegroundLocationController(source,{now},{true},{ fix ->
            val message=if(fix.accuracyMeters>50) "位置较粗略，等待精确定位" else "位置已更新"
            trip.recovered(message); editor.recovered(message)
        },{}, { event -> if(event.kind!=ForegroundLocationController.UnavailableKind.REJECTED) {
            trip.location(event.reason); editor.location(event.reason)
        } },scheduler)
        init { controller.visible(true); controller.request() }
        fun fresh(accuracy: Float=10f) { now++; emit(LocationFix(22.0,113.0,accuracy,now,"synthetic")) }
        fun expire() { now+=30_001; scheduler.runDue() }
    }
    @Test fun silentExpiryThenFreshFixReplacesBothLocationOwnedLabels() {
        for(accuracy in listOf(10f,300f)) {
            val s=Session(); s.fresh(); s.expire()
            assertEquals("位置已过期，等待新位置",s.tripText); assertEquals(s.tripText,s.editorText)
            s.fresh(accuracy)
            val expected=if(accuracy>50) "位置较粗略，等待精确定位" else "位置已更新"
            assertEquals(expected,s.tripText); assertEquals(expected,s.editorText)
        }
    }
    @Test fun explicitRestartAndFreshFixReplaceOnlyLocationFailureText() {
        val s=Session(); s.fresh(); s.fail("定位服务已关闭")
        assertEquals("定位服务已关闭",s.tripText); assertEquals(s.tripText,s.editorText)
        s.controller.request(); s.fresh()
        assertEquals("位置已更新",s.tripText); assertEquals("位置已更新",s.editorText)
    }
    @Test fun interveningSearchApplyAndManualErrorsOwnTheirLabelsAfterLocationRecovery() {
        for(message in listOf("搜索连接失败","应用失败，草稿已保留","手动坐标无效")) {
            val s=Session(); s.fresh(); s.expire(); s.trip.other(message); s.editor.other(message)
            s.fresh(); assertEquals(message,s.tripText); assertEquals(message,s.editorText)
        }
    }
    @Test fun normalFixCannotReplaceIdleOrSearchStatusWithoutLocationOwnership() {
        val s=Session(); s.trip.other("自动讲解未开启"); s.editor.other("正在搜索…"); s.fresh()
        assertEquals("自动讲解未开启",s.tripText); assertEquals("正在搜索…",s.editorText)
    }
}
