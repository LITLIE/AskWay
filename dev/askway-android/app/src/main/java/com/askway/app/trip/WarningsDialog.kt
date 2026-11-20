package com.askway.app.trip

import com.askway.app.ui.typography.AppTypography
import com.askway.app.ui.typography.TextRole

import android.content.Context
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AlertDialog

/** The header only shows a count; this bounded, scrollable surface retains every complete warning. */
object WarningsDialog {
    fun show(context: Context, warnings: List<String>) {
        if (warnings.isEmpty()) return
        val metrics = context.resources.displayMetrics
        val padding = (16 * metrics.density).toInt()
        val text = TextView(context).apply {
            AppTypography.apply(this,TextRole.BODY)
            setPadding(padding,padding,padding,padding)
            setTextIsSelectable(true)
            this.text = warnings.mapIndexed { index, warning -> "${index + 1}. $warning" }.joinToString("\n\n")
        }
        val scroll = ScrollView(context).apply {
            addView(text,ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.WRAP_CONTENT))
        }
        val viewport = FrameLayout(context).apply {
            val height = minOf((metrics.heightPixels * 0.55f).toInt(),(420 * metrics.density).toInt())
            addView(scroll,FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,height))
        }
        AlertDialog.Builder(context)
            .setTitle("全部核实提示（${warnings.size} 项）")
            .setView(viewport)
            .setPositiveButton("关闭",null)
            .show().also { AppTypography.bindDialog(it) }
    }
}
