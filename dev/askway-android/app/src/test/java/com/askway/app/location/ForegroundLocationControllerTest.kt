package com.askway.app.location

import org.junit.Assert.*
import org.junit.Test
import com.askway.app.testing.ManualCallbackScheduler

class ForegroundLocationControllerTest {
    private class Stream : ForegroundLocationController.Source {
        var starts=0; var stops=0
        val callbacks=mutableListOf<(LocationFix)->Unit>()
        override fun start(onFix: (LocationFix)->Unit,onFailure: (String)->Unit) { starts++; callbacks+=onFix }
        override fun stop() { stops++ }
    }
    @Test fun visibleRequestIsIdempotentAndHiddenStopsThenResumesOnlyRequestedStream() {
        val stream=Stream(); val accepted=mutableListOf<LocationFix>(); var now=100_000L
        val controller=ForegroundLocationController(stream,{now},{true},{accepted+=it},{},scheduler=ManualCallbackScheduler { now })
        controller.request(); assertEquals(0,stream.starts); controller.visible(true); controller.visible(true); controller.request()
        assertEquals(1,stream.starts); stream.callbacks.last()(LocationFix(22.0,113.0,200f,99_999,"synthetic"))
        assertEquals(1,accepted.size); assertNotNull(controller.fresh()); now=130_000; assertNull(controller.fresh())
        controller.visible(false); controller.visible(false); assertEquals(1,stream.stops)
        stream.callbacks.first()(LocationFix(22.1,113.1,5f,130_000,"synthetic")); assertEquals(1,accepted.size)
        controller.visible(true); assertEquals(2,stream.starts)
        stream.callbacks.first()(LocationFix(22.1,113.1,5f,130_000,"synthetic")); assertEquals(1,accepted.size)
        controller.stop(); controller.visible(true); assertEquals(2,stream.starts); assertEquals(2,stream.stops)
    }
    @Test fun scopeChangeAndInvalidOrDuplicateFixCannotPublish() {
        val stream=Stream(); var current=true; var count=0
        val controller=ForegroundLocationController(stream,{100_000},{current},{count++},{},scheduler=ManualCallbackScheduler { 100_000 })
        controller.visible(true); controller.request(); val callback=stream.callbacks.last()
        callback(LocationFix(Double.NaN,113.0,5f,99_999,"synthetic")); assertEquals(0,count)
        val fix=LocationFix(22.0,113.0,5f,99_999,"synthetic"); callback(fix); callback(fix); assertEquals(1,count)
        current=false; callback(fix.copy(elapsedMillis=100_000)); assertEquals(1,count)
    }
}
