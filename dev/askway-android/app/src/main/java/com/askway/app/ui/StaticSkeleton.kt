package com.askway.app.ui

import android.content.Context
import android.util.AttributeSet
import android.view.View
import android.widget.LinearLayout
import com.askway.app.R

/** Static decoration paired with an existing accessible loading message. No animation or action. */
class StaticSkeleton @JvmOverloads constructor(context:Context,attrs:AttributeSet?=null):LinearLayout(context,attrs) {
    init {
        orientation=VERTICAL;isSaveEnabled=false;importantForAccessibility=IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
        repeat(3) { index ->
            addView(View(context).apply {setBackgroundColor(context.getColor(R.color.outline_soft))},
                LayoutParams(LayoutParams.MATCH_PARENT,resources.getDimensionPixelSize(if(index==0)R.dimen.space_16 else R.dimen.space_12)).apply {
                    topMargin=resources.getDimensionPixelSize(R.dimen.space_8)
                })
        }
    }
}
