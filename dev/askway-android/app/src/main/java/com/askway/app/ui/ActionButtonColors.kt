package com.askway.app.ui

import com.askway.app.R
import com.google.android.material.button.MaterialButton

/** Stateful semantic tints. Day/night resource resolution also applies to programmatic buttons. */
object ActionButtonColors {
    fun outlined(button:MaterialButton) {
        val colors=button.context.getColorStateList(R.color.text_action)
        button.setTextColor(colors)
        button.iconTint=colors
        button.strokeColor=button.context.getColorStateList(R.color.outlined_action_stroke)
        button.rippleColor=button.context.getColorStateList(R.color.outlined_action_ripple)
    }
}
