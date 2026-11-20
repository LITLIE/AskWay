package com.askway.app.ui.typography

import com.askway.app.R

object TypographyResources {
    fun dimensionId(scale: TextScale, role: TextRole): Int = when (role) {
        TextRole.BODY -> when (scale) {
            TextScale.SMALL -> R.dimen.text_body_small
            TextScale.STANDARD -> R.dimen.text_body_standard
            TextScale.LARGE -> R.dimen.text_body_large
        }
        TextRole.SECONDARY -> when (scale) {
            TextScale.SMALL -> R.dimen.text_secondary_small
            TextScale.STANDARD -> R.dimen.text_secondary_standard
            TextScale.LARGE -> R.dimen.text_secondary_large
        }
        TextRole.TITLE -> when (scale) {
            TextScale.SMALL -> R.dimen.text_title_small
            TextScale.STANDARD -> R.dimen.text_title_standard
            TextScale.LARGE -> R.dimen.text_title_large
        }
        TextRole.EMPHASIS -> when (scale) {
            TextScale.SMALL -> R.dimen.text_emphasis_small
            TextScale.STANDARD -> R.dimen.text_emphasis_standard
            TextScale.LARGE -> R.dimen.text_emphasis_large
        }
    }
    fun px(scale: TextScale, role: TextRole, dimensionPx: (Int) -> Float): Float = dimensionPx(dimensionId(scale, role))
}
