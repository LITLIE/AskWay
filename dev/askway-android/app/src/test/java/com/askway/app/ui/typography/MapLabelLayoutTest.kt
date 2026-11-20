package com.askway.app.ui.typography

import org.junit.Assert.*
import org.junit.Test

class MapLabelLayoutTest {
    private fun marker(x:Float,y:Float=516f)=GlyphRect(x-48f,y-51f,x+48f,y+51f)
    @Test fun currentSevenCollinearLongNamesAreWholeOrOmittedAndNeverOverdraw() {
        val viewport=GlyphRect(24f,24f,960f,636f)
        val markers=(0..6).map { marker(144f+116f*it) }
        val accepted=mutableListOf<GlyphRect>()
        markers.forEach { anchor ->
            MapLabelLayout.place(400f,-36f,12f,anchor,viewport,markers+accepted,24f)?.let {
                assertTrue(viewport.contains(it.bounds))
                assertFalse(markers.any { marker -> marker.overlaps(it.bounds) })
                assertFalse(accepted.any { prior -> prior.overlaps(it.bounds) })
                accepted.add(it.bounds)
            }
        }
        assertTrue(accepted.isNotEmpty());assertTrue("Crowded whole labels must be omitted",accepted.size<7)
    }
    @Test fun occupiedAboveLaneUsesWholeBelowLane() {
        val anchor=GlyphRect(202f,252f,298f,348f)
        val above=GlyphRect(170f,190f,330f,252f)
        val result=MapLabelLayout.place(140f,-30f,10f,anchor,GlyphRect(0f,0f,500f,600f),listOf(anchor,above),8f)!!
        assertTrue(result.bounds.top>=anchor.bottom+8f)
        assertEquals(140f,result.bounds.right-result.bounds.left,0f)
    }
    @Test fun fullNameWiderThanViewportIsOmittedWithoutShrinking() {
        assertNull(MapLabelLayout.place(600f,-30f,10f,marker(250f,300f),GlyphRect(0f,0f,500f,600f),emptyList(),8f))
    }
    @Test fun noAvailableAboveOrBelowLaneOmitsWholeName() {
        val viewport=GlyphRect(0f,0f,500f,160f);val anchor=GlyphRect(202f,32f,298f,128f)
        assertNull(MapLabelLayout.place(140f,-30f,10f,anchor,viewport,listOf(anchor),8f))
    }
    @Test fun futureMarkersAndCurrentLocationAreReservedBeforeAnyLabel() {
        val anchor=GlyphRect(202f,252f,298f,348f)
        val futureMarker=GlyphRect(170f,180f,330f,250f)
        val currentLocation=GlyphRect(170f,350f,330f,420f)
        assertNull(MapLabelLayout.place(140f,-30f,10f,anchor,GlyphRect(0f,0f,500f,600f),listOf(anchor,futureMarker,currentLocation),8f))
    }
    @Test fun edgeLabelClampsTextOnlyAndNeverMutatesAnchor() {
        val anchor=GlyphRect(2f,252f,98f,348f);val before=anchor.copy()
        val result=MapLabelLayout.place(140f,-30f,10f,anchor,GlyphRect(0f,0f,500f,600f),listOf(anchor),8f)!!
        assertEquals(0f,result.bounds.left,0f);assertEquals(before,anchor)
    }
    @Test fun separatedNamesRemainAtTheirOriginalAnchorCenter() {
        val anchor=GlyphRect(202f,252f,298f,348f)
        val result=MapLabelLayout.place(140f,-30f,10f,anchor,GlyphRect(0f,0f,500f,600f),listOf(anchor),8f)!!
        assertEquals(250f,result.centerX,0f)
    }
    @Test fun acceptedTextReservesSpacingForLaterText() {
        val anchor=GlyphRect(202f,252f,298f,348f);val viewport=GlyphRect(0f,0f,500f,600f)
        val first=MapLabelLayout.place(140f,-30f,10f,anchor,viewport,listOf(anchor),8f)!!
        val second=MapLabelLayout.place(140f,-30f,10f,anchor,viewport,listOf(anchor,first.bounds),8f)!!
        assertFalse(first.bounds.overlaps(second.bounds));assertTrue(second.bounds.top>=anchor.bottom+8f)
    }
    @Test fun touchingRectEdgesAreNotOverlappingInteriors() {
        assertFalse(GlyphRect(0f,0f,10f,10f).overlaps(GlyphRect(10f,0f,20f,10f)))
    }
    @Test(expected=IllegalArgumentException::class) fun invalidActualFontMetricsAreRejected() {
        MapLabelLayout.place(140f,Float.NaN,10f,marker(250f),GlyphRect(0f,0f,500f,600f),emptyList(),8f)
    }
}
