package com.askway.app.ui.typography

import android.app.Dialog
import android.content.Context
import android.util.TypedValue
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.widget.TextView
import android.graphics.Rect
import android.text.method.MovementMethod
import android.text.method.ScrollingMovementMethod
import java.util.WeakHashMap
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.NumberPicker
import android.widget.CalendarView
import android.content.res.ColorStateList
import android.os.Build
import android.text.StaticLayout
import android.text.TextPaint
import android.text.Layout
import androidx.appcompat.widget.Toolbar
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.lifecycleScope
import com.askway.app.R
import com.askway.app.data.AppPrefs
import com.askway.app.map.RouteMapHost
import com.google.android.material.bottomnavigation.BottomNavigationView
import com.google.android.material.textfield.TextInputLayout
import com.google.android.material.snackbar.Snackbar
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel

/** Presentation only. Resources perform the platform's current sp -> px conversion. */
object AppTypography {
    private data class TitleInteraction(
        val movement: MovementMethod?, val clickable: Boolean, val longClickable: Boolean,
        val focusable: Boolean, val touchFocusable: Boolean, val minimumHeight: Int,
        val verticalScrollbar: Boolean, var scrolling: Boolean = false
    )
    private val titleInteractions = WeakHashMap<TextView, TitleInteraction>()
    private fun lineHeight(context: Context, role: TextRole, scale: TextScale, text: String): Int {
        val paint = TextPaint().apply { textSize = px(context, role, scale) }
        return StaticLayout.Builder.obtain(text, 0, text.length, paint, Int.MAX_VALUE / 4)
            .setAlignment(Layout.Alignment.ALIGN_NORMAL).setIncludePad(true)
            .apply { if (Build.VERSION.SDK_INT >= 28) setUseLineSpacingFromFallbacks(true) }
            .build().height
    }
    fun current(context: Context): TextScale = AppPrefs.get(context).textScale
    fun dimensionId(scale: TextScale, role: TextRole): Int = TypographyResources.dimensionId(scale, role)
    fun px(context: Context, role: TextRole, scale: TextScale = current(context)): Float =
        TypographyResources.px(scale, role) { context.resources.getDimension(it) }

    fun appearanceId(scale: TextScale, role: TextRole): Int = when (role) {
        TextRole.BODY -> when (scale) {
            TextScale.SMALL -> R.style.TextAppearance_AskWay_Body_Small
            TextScale.STANDARD -> R.style.TextAppearance_AskWay_Body_Standard
            TextScale.LARGE -> R.style.TextAppearance_AskWay_Body_Large
        }
        TextRole.SECONDARY -> when (scale) {
            TextScale.SMALL -> R.style.TextAppearance_AskWay_Secondary_Small
            TextScale.STANDARD -> R.style.TextAppearance_AskWay_Secondary_Standard
            TextScale.LARGE -> R.style.TextAppearance_AskWay_Secondary_Large
        }
        TextRole.TITLE -> when (scale) {
            TextScale.SMALL -> R.style.TextAppearance_AskWay_Title_Small
            TextScale.STANDARD -> R.style.TextAppearance_AskWay_Title_Standard
            TextScale.LARGE -> R.style.TextAppearance_AskWay_Title_Large
        }
        TextRole.EMPHASIS -> when (scale) {
            TextScale.SMALL -> R.style.TextAppearance_AskWay_Emphasis_Small
            TextScale.STANDARD -> R.style.TextAppearance_AskWay_Emphasis_Standard
            TextScale.LARGE -> R.style.TextAppearance_AskWay_Emphasis_Large
        }
    }

    fun role(view: TextView): TextRole = when (val tag = view.getTag(R.id.askway_text_role)) {
        is TextRole -> tag
        is String -> TextRole.entries.firstOrNull { it.name == tag } ?: TextRole.BODY
        else -> if (view.id == androidx.appcompat.R.id.alertTitle || view.id == android.R.id.title) TextRole.TITLE else TextRole.BODY
    }

    fun apply(textView: TextView, role: TextRole = role(textView), scale: TextScale = current(textView.context)) {
        textView.setTag(R.id.askway_text_role, role)
        val pixels = px(textView.context, role, scale)
        setPixels(textView, pixels)
    }

    private fun setPixels(textView: TextView, pixels: Float) {
        if (textView is Button || textView is EditText || textView.isClickable) {
            val minimum=textView.resources.getDimensionPixelSize(R.dimen.touch_target_min)
            if(textView.minimumHeight<minimum)textView.minimumHeight=minimum
            if(textView.minimumWidth<minimum)textView.minimumWidth=minimum
        }
        if(textView is Button && (textView.maxLines!=Int.MAX_VALUE || textView.ellipsize!=null)) {
            textView.setSingleLine(false);textView.maxLines=Int.MAX_VALUE;textView.ellipsize=null
        }
        if (textView.textSize != pixels) textView.setTextSize(TypedValue.COMPLEX_UNIT_PX, pixels)
    }

    fun applyTree(root: View, scale: TextScale = current(root.context)) {
        TypographyTree.apply(AndroidNode(root), scale)
    }

    private class AndroidNode(private val view: View) : TypographyNode {
        override val textRole: TextRole? get() = (view as? TextView)?.let { role(it) }
        override val children: List<TypographyNode> get() = if (view is ViewGroup)
            (0 until view.childCount).map { AndroidNode(view.getChildAt(it)) } else emptyList()
        override fun dimensionPixels(resourceId: Int): Float = view.resources.getDimension(resourceId)
        override fun setTextPixels(pixels: Float) {
            val text = view as TextView
            text.setTag(R.id.askway_text_role, role(text))
            setPixels(text, pixels)
        }
        override fun applyComponentStyle(scale: TextScale): Boolean = componentStyle(view, scale)
    }

    private fun componentStyle(root: View, scale: TextScale): Boolean {
        if (root is RouteMapHost) {
            root.updateTypography(scale)
            return true // The SDK subtree is outside application text ownership.
        }
        val stamp = "${scale.name}:${root.resources.configuration.hashCode()}"
        if(root is NumberPicker && Build.VERSION.SDK_INT>=29) {
            val pixels=px(root.context,TextRole.BODY,scale)
            if(root.textSize!=pixels)root.textSize=pixels
            val color=root.context.getColor(R.color.ink_primary)
            if(root.textColor!=color)root.textColor=color
        }
        if(root is CalendarView && root.getTag(R.id.askway_typography_stamp)!=stamp) {
            root.setDateTextAppearance(appearanceId(scale,TextRole.BODY))
            root.setWeekDayTextAppearance(appearanceId(scale,TextRole.BODY))
            root.setTag(R.id.askway_typography_stamp,stamp)
        }
        if (root is Toolbar) {
            if (root.getTag(R.id.askway_typography_stamp) != stamp) {
                root.setTitleTextAppearance(root.context, appearanceId(scale, TextRole.TITLE))
                root.setSubtitleTextAppearance(root.context, appearanceId(scale, TextRole.BODY))
                val titleHeight = lineHeight(root.context, TextRole.TITLE, scale, root.title?.toString().orEmpty().ifBlank { "问途" })
                root.minimumHeight = maxOf(root.resources.getDimensionPixelSize(R.dimen.touch_target_min),
                    titleHeight + root.resources.getDimensionPixelSize(R.dimen.space_16))
                root.setTag(R.id.askway_typography_stamp, stamp)
            }
            return true // Public styles own the internal title/subtitle views.
        }
        if (root is BottomNavigationView) {
            if (root.getTag(R.id.askway_typography_stamp) != stamp) {
                root.itemTextAppearanceActive = appearanceId(scale, TextRole.BODY)
                root.itemTextAppearanceInactive = appearanceId(scale, TextRole.BODY)
                val padding = root.resources.getDimensionPixelSize(R.dimen.space_8)
                root.itemPaddingTop = padding
                root.itemPaddingBottom = padding
                root.minimumHeight = root.itemIconSize + lineHeight(root.context, TextRole.BODY, scale, "问途行程我的") + padding * 3
                root.setTag(R.id.askway_typography_stamp, stamp)
            }
            return true
        }
        if (root is TextInputLayout && root.getTag(R.id.askway_typography_stamp) != stamp) {
            val appearance = appearanceId(scale, TextRole.BODY)
            root.setHintTextAppearance(appearance)
            root.setErrorTextAppearance(appearance)
            root.setHelperTextTextAppearance(appearance)
            root.setPlaceholderTextAppearance(appearance)
            root.setCounterTextAppearance(appearance)
            root.setCounterOverflowTextAppearance(appearance)
            root.defaultHintTextColor=ColorStateList.valueOf(root.context.getColor(R.color.ink_secondary))
            root.hintTextColor=ColorStateList.valueOf(root.context.getColor(R.color.brand_dark))
            root.setTag(R.id.askway_typography_stamp, stamp)
        }
        return false
    }

    /** Hidden roots stay subscribed. View destruction cancels both the collector and observer. */
    fun bind(root: View, owner: LifecycleOwner) {
        if (owner.lifecycle.currentState == Lifecycle.State.DESTROYED || root.getTag(R.id.askway_typography_binding) != null) return
        val layout = ViewTreeObserver.OnGlobalLayoutListener { applyTree(root) }
        root.viewTreeObserver.addOnGlobalLayoutListener(layout)
        val binding = TypographyBinding(AppPrefs.get(root.context).textScaleChanges, owner.lifecycleScope) { applyTree(root, it) }
        root.setTag(R.id.askway_typography_binding, binding)
        owner.lifecycle.addObserver(object : DefaultLifecycleObserver {
            override fun onDestroy(owner: LifecycleOwner) {
                binding.close()
                if (root.viewTreeObserver.isAlive) root.viewTreeObserver.removeOnGlobalLayoutListener(layout)
                root.setTag(R.id.askway_typography_binding, null)
                owner.lifecycle.removeObserver(this)
            }
        })
    }

    /** Dialog owns a separate window; leaves business onShow/onDismiss listeners intact. */
    fun bindDialog(dialog: Dialog) {
        val root = dialog.window?.decorView ?: return
        if (!dialog.isShowing || root.getTag(R.id.askway_typography_binding) != null) return
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val layout = ViewTreeObserver.OnGlobalLayoutListener { dialogChrome(dialog);applyTree(root) }
        root.viewTreeObserver.addOnGlobalLayoutListener(layout)
        val binding = TypographyBinding(AppPrefs.get(root.context).textScaleChanges, scope) { dialogChrome(dialog);applyTree(root, it) }
        root.setTag(R.id.askway_typography_binding, binding)
        root.addOnAttachStateChangeListener(object : View.OnAttachStateChangeListener {
            override fun onViewAttachedToWindow(view: View) { applyTree(view) }
            override fun onViewDetachedFromWindow(view: View) {
                binding.close(); scope.cancel()
                if (view.viewTreeObserver.isAlive) view.viewTreeObserver.removeOnGlobalLayoutListener(layout)
                view.setTag(R.id.askway_typography_binding, null)
                view.removeOnAttachStateChangeListener(this)
            }
        })
    }

    fun <T : Dialog> show(dialog: T): T = dialog.also { it.show(); bindDialog(it) }

    fun bindLeaf(view:TextView) {
        if(view.getTag(R.id.askway_typography_leaf)!=null)return
        view.setTag(R.id.askway_typography_leaf,true)
        view.addOnAttachStateChangeListener(object:View.OnAttachStateChangeListener {
            private var scope:CoroutineScope?=null
            private var binding:TypographyBinding?=null
            override fun onViewAttachedToWindow(v:View) {
                var parent=v.parent
                while(parent is View){if(parent is RouteMapHost)return;parent=(parent as View).parent}
                scope=CoroutineScope(SupervisorJob()+Dispatchers.Main.immediate)
                binding=TypographyBinding(AppPrefs.get(v.context).textScaleChanges,requireNotNull(scope)){apply(view,scale=it)}
            }
            override fun onViewDetachedFromWindow(v:View) {binding?.close();binding=null;scope?.cancel();scope=null}
        })
    }

    /** Snackbar may attach above the Activity's bound root and owns its own lifetime. */
    private fun bindTransientRoot(root: View) {
        if (root.getTag(R.id.askway_typography_binding) != null) return
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val layout = ViewTreeObserver.OnGlobalLayoutListener { applyTree(root) }
        root.viewTreeObserver.addOnGlobalLayoutListener(layout)
        val binding = TypographyBinding(AppPrefs.get(root.context).textScaleChanges, scope) { applyTree(root, it) }
        root.setTag(R.id.askway_typography_binding, binding)
        root.addOnAttachStateChangeListener(object : View.OnAttachStateChangeListener {
            override fun onViewAttachedToWindow(view: View) { applyTree(view) }
            override fun onViewDetachedFromWindow(view: View) {
                binding.close(); scope.cancel()
                if (view.viewTreeObserver.isAlive) view.viewTreeObserver.removeOnGlobalLayoutListener(layout)
                view.setTag(R.id.askway_typography_binding, null)
                view.removeOnAttachStateChangeListener(this)
            }
        })
    }

    private fun dialogChrome(dialog: Dialog) {
        val root=dialog.window?.decorView ?: return
        root.findViewById<TextView>(androidx.appcompat.R.id.alertTitle)?.let {
            dialogTitle(it, root)
        }
        val buttons=when(dialog) {
            is androidx.appcompat.app.AlertDialog -> listOf(-1,-2,-3).mapNotNull {dialog.getButton(it)}
            is android.app.AlertDialog -> listOf(-1,-2,-3).mapNotNull {dialog.getButton(it)}
            else -> emptyList()
        }
        val visible=buttons.filter {it.visibility==View.VISIBLE && it.text.isNotEmpty()}
        buttons.forEach {button ->
            val colors=button.context.getColorStateList(R.color.text_action)
            if(button.textColors!=colors)button.setTextColor(colors)
        }
        (visible.firstOrNull()?.parent as? LinearLayout)?.let {panel ->
            if(panel.orientation!=LinearLayout.VERTICAL)panel.orientation=LinearLayout.VERTICAL
            visible.forEach {button ->
                val p=button.layoutParams
                if(p.width!=ViewGroup.LayoutParams.MATCH_PARENT || p is LinearLayout.LayoutParams && p.weight!=0f)
                    button.layoutParams=LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.WRAP_CONTENT)
            }
            // List dialogs reserve only the button panel's minimum height. Material wraps
            // this column in a ScrollView, whose old one-button minimum clips the last action.
            val padding=panel.paddingTop+panel.paddingBottom
            val required=padding+visible.sumOf {button ->
                val paint=TextPaint(button.paint).apply {textSize=px(button.context,TextRole.BODY)}
                val width=(button.width-button.compoundPaddingLeft-button.compoundPaddingRight)
                    .takeIf {it>0} ?: (root.resources.displayMetrics.widthPixels-root.resources.getDimensionPixelSize(R.dimen.space_24)*2).coerceAtLeast(1)
                val text=button.text
                val layout=StaticLayout.Builder.obtain(text,0,text.length,paint,width)
                    .setIncludePad(button.includeFontPadding)
                    .apply {if(Build.VERSION.SDK_INT>=28)setUseLineSpacingFromFallbacks(true)}.build()
                val margins=(button.layoutParams as? ViewGroup.MarginLayoutParams)?.let {it.topMargin+it.bottomMargin} ?: 0
                maxOf(button.minimumHeight,layout.height+button.compoundPaddingTop+button.compoundPaddingBottom)+margins
            }
            root.findViewById<View>(androidx.appcompat.R.id.buttonPanel)?.let {outer ->
                if(outer.minimumHeight!=required)outer.minimumHeight=required
            }
        }
    }

    /** Long names remain complete without consuming the body and fixed actions. */
    private fun dialogTitle(title: TextView, root: View) {
        val previous = titleInteractions.getOrPut(title) {
            TitleInteraction(title.movementMethod, title.isClickable, title.isLongClickable,
                title.isFocusable, title.isFocusableInTouchMode, title.minimumHeight,
                title.isVerticalScrollBarEnabled).also { title.setSingleLine(false) }
        }
        val frame = Rect().also(root::getWindowVisibleDisplayFrame)
        val available = frame.height().takeIf { it > 0 } ?: root.resources.displayMetrics.heightPixels
        val budget = maxOf(root.resources.getDimensionPixelSize(R.dimen.touch_target_min), available / 3)
        // TextView maxLines and maxHeight share one mode: setting maxLines again would
        // remove this height budget and continuously relayout the dialog.
        if (title.maxHeight != budget) title.maxHeight = budget
        if (title.ellipsize != null) title.ellipsize = null
        title.setHorizontallyScrolling(false)
        val overflow = (title.layout?.height ?: 0) + title.compoundPaddingTop + title.compoundPaddingBottom > budget
        if (overflow && !previous.scrolling) {
            title.movementMethod = ScrollingMovementMethod.getInstance()
            title.isVerticalScrollBarEnabled = true
            previous.scrolling = true
        } else if (!overflow && previous.scrolling) {
            title.movementMethod = previous.movement
            title.isClickable = previous.clickable
            title.isLongClickable = previous.longClickable
            title.isFocusable = previous.focusable
            title.isFocusableInTouchMode = previous.touchFocusable
            title.minimumHeight = previous.minimumHeight
            title.isVerticalScrollBarEnabled = previous.verticalScrollbar
            title.scrollTo(0, 0)
            previous.scrolling = false
        }
    }

    /** Application-owned transient text replaces unstyleable system Toast windows. */
    fun message(root: View, text: String) {
        val bar=Snackbar.make(root,text,Snackbar.LENGTH_LONG)
        bar.animationMode=Snackbar.ANIMATION_MODE_FADE
        bar.setBackgroundTint(root.context.getColor(R.color.surface_variant))
        bar.view.findViewById<TextView>(com.google.android.material.R.id.snackbar_text)?.let {
            it.maxLines=Int.MAX_VALUE;it.ellipsize=null;it.setTextColor(root.context.getColor(R.color.ink_primary))
        }
        bar.setAction("关闭") {bar.dismiss()};bar.setActionTextColor(root.context.getColor(R.color.brand_dark))
        val navigation=root.rootView.findViewById<View>(R.id.bottom_navigation)
        val player=root.rootView.findViewById<View>(R.id.player_bar)
        when {navigation?.visibility==View.VISIBLE -> bar.setAnchorView(navigation);player?.visibility==View.VISIBLE -> bar.setAnchorView(player)}
        bindTransientRoot(bar.view);bar.show()
    }
}
