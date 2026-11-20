package com.askway.app.ui.typography

import org.junit.Assert.*
import org.junit.Test

class GlyphFrameTest {
    @Test fun largeMeasuredGlyphExpandsBitmapAndKeepsVerticalPadding() {
        val frame=GlyphFrame.measure(92.75f,-50f,12f,8f,40f)
        assertEquals(109,frame.width);assertEquals(78,frame.height)
        assertEquals(54.5f,frame.centerX,0f);assertEquals(58f,frame.baseline,0f)
        assertTrue(frame.baseline-50f>=8f);assertTrue(frame.height-(frame.baseline+12f)>=8f)
    }
    @Test fun smallGlyphKeepsMinimumRegionAndUsesRealFontAscentForBaseline() {
        val frame=GlyphFrame.measure(12f,-10f,3f,4f,48f)
        assertEquals(48,frame.width);assertEquals(48,frame.height);assertEquals(27.5f,frame.baseline,0f)
    }
    @Test fun newFontMetricsAreMeasuredAgainWithoutReusingOldBitmapDimensions() {
        val before=GlyphFrame.measure(12f,-10f,3f,4f,48f)
        val after=GlyphFrame.measure(122.1f,-60f,14f,4f,48f)
        assertEquals(131,after.width);assertEquals(82,after.height);assertTrue(after.width>before.width)
    }
    @Test fun visibleStationPlateFitsCurrentSevenSpacingWithoutShrinkingBitmapRegion() {
        val draw=GlyphDrawFrame.measure(26f,-36f,12f,24f,96f,144f)
        assertTrue("Visible content must fit the observed116px station spacing",draw.content.width<=116)
        assertEquals(144,draw.bitmap.width);assertEquals(144,draw.bitmap.height)
        assertTrue(draw.left>0);assertTrue(draw.top>0)
        assertEquals(draw.bitmap.baseline,draw.top+draw.content.baseline,0.001f)
    }
    @Test fun actualLargerFontMetricsGrowHeightInsteadOfBeingScaledDown() {
        val draw=GlyphDrawFrame.measure(54f,-84f,21f,24f,96f,144f)
        assertEquals(102,draw.content.width);assertEquals(153,draw.content.height)
        assertEquals(144,draw.bitmap.width);assertEquals(153,draw.bitmap.height)
        assertTrue(draw.top+draw.content.baseline-84f>=24f)
        assertTrue(draw.bitmap.height-(draw.top+draw.content.baseline+21f)>=24f)
    }
    @Test fun multipleDigitsExpandBothFramesAndNeverClipMeasuredAdvance() {
        val draw=GlyphDrawFrame.measure(220f,-84f,21f,24f,96f,144f)
        assertEquals(268,draw.content.width);assertEquals(268,draw.bitmap.width)
        assertEquals(0f,draw.left,0f)
    }
    @Test fun unchangedVisualMinimumPreservesExistingPoiAndTurnFramesExactly() {
        val original=GlyphFrame.measure(62f,-54f,13f,24f,144f)
        val draw=GlyphDrawFrame.measure(62f,-54f,13f,24f,144f,144f)
        assertEquals(original,draw.bitmap);assertEquals(original,draw.content)
        assertEquals(0f,draw.left,0f);assertEquals(0f,draw.top,0f)
    }
    @Test(expected=IllegalArgumentException::class) fun bitmapMinimumCannotBeSmallerThanVisualMinimum() {
        GlyphDrawFrame.measure(26f,-36f,12f,24f,144f,96f)
    }
}
