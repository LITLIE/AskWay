package com.askway.app.ui.typography

import com.askway.app.R
import org.junit.Assert.*
import org.junit.Test

class TypographyResourcesTest {
    @Test fun eachRoleSelectsTheCorrectSmallStandardAndLargeResource() {
        val expected=listOf(
            TextRole.BODY to listOf(R.dimen.text_body_small,R.dimen.text_body_standard,R.dimen.text_body_large),
            TextRole.SECONDARY to listOf(R.dimen.text_secondary_small,R.dimen.text_secondary_standard,R.dimen.text_secondary_large),
            TextRole.TITLE to listOf(R.dimen.text_title_small,R.dimen.text_title_standard,R.dimen.text_title_large),
            TextRole.EMPHASIS to listOf(R.dimen.text_emphasis_small,R.dimen.text_emphasis_standard,R.dimen.text_emphasis_large))
        expected.forEach { (role,ids) -> TextScale.entries.forEachIndexed {i,scale -> assertEquals(ids[i],TypographyResources.dimensionId(scale,role))} }
        assertEquals(12,expected.flatMap {it.second}.distinct().size)
    }
    @Test fun platformDimensionPixelsPassThroughWithoutAnotherFontScaleOrDensityConversion() {
        val queries=mutableListOf<Int>()
        val px=TypographyResources.px(TextScale.LARGE,TextRole.BODY){id->queries.add(id);37.125f}
        assertEquals(listOf(R.dimen.text_body_large),queries);assertEquals(37.125f,px,0f)
    }
    @Test fun configurationRefreshReadsNewPlatformPixelsInsteadOfCachingOldSizes() {
        var platform=17.25f
        assertEquals(17.25f,TypographyResources.px(TextScale.SMALL,TextRole.TITLE){platform},0f)
        platform=53.75f
        assertEquals(53.75f,TypographyResources.px(TextScale.SMALL,TextRole.TITLE){platform},0f)
    }
}
