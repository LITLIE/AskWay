package com.askway.app.testing

import android.graphics.Rect
import android.graphics.drawable.ColorDrawable
import android.os.Build
import android.os.Looper
import android.util.TypedValue
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.appcompat.widget.Toolbar
import com.askway.app.map.RouteMapHost
import com.askway.app.ui.typography.AppTypography
import com.askway.app.ui.typography.TextRole
import org.json.JSONArray
import org.json.JSONObject

/** Debug-only, read-only View inspection. Never emits text, credentials, coordinates or business state. */
object G5TypographyInspection {
    @JvmStatic fun snapshot(root:View):String {
        check(Looper.myLooper()==Looper.getMainLooper()) {"Capture actual Views on the main thread"}
        val rows=JSONArray();val metrics=root.resources.displayMetrics;val scale=AppTypography.current(root.context)
        fun id(view:View)=try {view.resources.getResourceEntryName(view.id)}catch(_:Exception){"none"}
        fun background(view:View):Int? {
            (view.background as? ColorDrawable)?.let {return it.color}
            return (view.parent as? View)?.let(::background)
        }
        fun visit(view:View,path:String) {
            if(rows.length()>=4096)return
            val rect=Rect();val visible=view.getLocalVisibleRect(rect)
            val location=IntArray(2);view.getLocationOnScreen(location)
            val row=JSONObject().put("path",path).put("id",id(view)).put("class",view.javaClass.name)
                .put("shown",view.isShown).put("enabled",view.isEnabled).put("clickable",view.isClickable)
                .put("widthDp",view.width/metrics.density).put("heightDp",view.height/metrics.density)
                .put("visibleWidthDp",if(visible)rect.width()/metrics.density else 0)
                .put("visibleHeightDp",if(visible)rect.height()/metrics.density else 0)
                .put("screenLeft",location[0]+rect.left).put("screenTop",location[1]+rect.top)
            if(view is TextView) {
                val toolbar=view.parent as? Toolbar
                val role=if(toolbar!=null && view.text==toolbar.title)TextRole.TITLE else AppTypography.role(view)
                val dimension=AppTypography.dimensionId(scale,role);val raw=TypedValue();view.resources.getValue(dimension,raw,true)
                val layout=view.layout
                row.put("role",role.name).put("textSizePx",view.textSize).put("resourcePx",view.resources.getDimension(dimension))
                    .put("rawDimension",TypedValue.complexToFloat(raw.data)).put("rawUnit",raw.data and TypedValue.COMPLEX_UNIT_MASK)
                    .put("chars",view.text.length).put("lines",layout?.lineCount ?: 0)
                    .put("ellipsis",if(layout==null)0 else (0 until layout.lineCount).sumOf {layout.getEllipsisCount(it)})
                    .put("foregroundArgb",view.currentTextColor).put("backgroundArgb",background(view) ?: JSONObject.NULL)
                    .put("ownBackgroundArgb",(view.background as? ColorDrawable)?.color ?: JSONObject.NULL)
                    .put("layoutHeightPx",layout?.height ?: 0).put("layoutWidthPx",layout?.width ?: 0)
                    .put("maxLineWidthPx",if(layout==null)0f else (0 until layout.lineCount).maxOfOrNull {layout.getLineWidth(it)} ?: 0f)
                    .put("contentHeightPx",view.height-view.compoundPaddingTop-view.compoundPaddingBottom)
                    .put("contentWidthPx",view.width-view.compoundPaddingLeft-view.compoundPaddingRight)
                    .put("selectionStart",view.selectionStart).put("selectionEnd",view.selectionEnd)
            }
            rows.put(row)
            if(view is RouteMapHost)return // SDK internals and base-map labels are not application text.
            if(view is ViewGroup)for(i in 0 until view.childCount)visit(view.getChildAt(i),"$path/$i")
        }
        visit(root,"0")
        return JSONObject().put("api",Build.VERSION.SDK_INT).put("displayId",root.display?.displayId ?: -1).put("tier",scale.name).put("fontScale",root.resources.configuration.fontScale)
            .put("uiMode",root.resources.configuration.uiMode).put("density",metrics.density).put("densityDpi",metrics.densityDpi)
            .put("scope","Actual current Views; solid drawable background only, unknown colors require real screenshot inspection")
            .put("views",rows).toString()
    }
}
