package com.askway.app.map

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.util.AttributeSet
import android.view.View
import android.text.StaticLayout
import android.text.TextPaint
import android.text.Layout
import com.askway.app.R
import com.askway.app.ui.typography.AppTypography
import com.askway.app.ui.typography.TextRole
import com.askway.app.ui.typography.TextScale
import com.askway.app.ui.typography.GlyphFrame
import com.askway.app.ui.typography.GlyphRect
import com.askway.app.ui.typography.MapLabelLayout
import com.askway.app.trip.Spot
import kotlin.math.max
import kotlin.math.min

/**
 * SimpleMapView —— 自绘离线地图（降级方案）。
 *
 * 当高德地图不可用（Key 失效 / SDK 初始化失败）时，用本 View 兜底展示：
 *   - 将行程内所有带坐标站点投影到固定视口（等比 + 边距）
 *   - 绘制站点编号圆点、站名、以及按顺序连接的折线
 *   - 绘制当前位置点
 *
 * 不依赖任何第三方 SDK，保证页面永不因地图问题崩溃。
 */
class SimpleMapView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : View(context, attrs, defStyleAttr) {

    private var spots: List<Spot> = emptyList()
    private var paths: List<MapPath> = emptyList()
    private var currentLat: Double? = null
    private var currentLng: Double? = null

    private val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = context.getColor(R.color.surface_variant)
        style = Paint.Style.FILL
    }
    private val linePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = context.getColor(R.color.brand)
        style = Paint.Style.STROKE
        strokeWidth = 4f
        pathEffect = android.graphics.DashPathEffect(floatArrayOf(14f, 10f), 0f)
    }
    private val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = context.getColor(R.color.brand)
        style = Paint.Style.FILL
    }
    private val dotRingPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = context.getColor(R.color.on_brand)
        style = Paint.Style.STROKE
        strokeWidth = 3f
    }
    private val indexPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = context.getColor(R.color.on_brand)
        textAlign = Paint.Align.CENTER
        isFakeBoldText = true
    }
    private val currentTextPaint=Paint(indexPaint)
    private val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = context.getColor(R.color.ink_primary)
        textAlign = Paint.Align.CENTER
    }
    private val currentPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = context.getColor(R.color.warn)
        style = Paint.Style.FILL
    }
    private val emptyPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = context.getColor(R.color.ink_secondary)
        textAlign = Paint.Align.CENTER
    }

    private var typographyStamp=""
    private data class MapGlyph(val x:Float,val y:Float,val frame:GlyphFrame) {
        val bounds get()=GlyphRect(x-frame.width/2f,y-frame.height/2f,x+frame.width/2f,y+frame.height/2f)
    }
    init { updateTypography(AppTypography.current(context)) }

    fun updateTypography(scale: TextScale) {
        val stamp="${scale.name}:${resources.configuration.hashCode()}:${resources.displayMetrics.densityDpi}:${context.getColor(R.color.surface_variant)}"
        if(stamp==typographyStamp)return
        typographyStamp=stamp
        indexPaint.textSize = AppTypography.px(context, TextRole.BODY, scale)
        labelPaint.textSize = AppTypography.px(context, TextRole.BODY, scale)
        emptyPaint.textSize = AppTypography.px(context, TextRole.BODY, scale)
        currentTextPaint.textSize = AppTypography.px(context, TextRole.BODY, scale)
        bgPaint.color = context.getColor(R.color.surface_variant)
        linePaint.color = context.getColor(R.color.brand)
        dotPaint.color = context.getColor(R.color.brand)
        dotRingPaint.color = context.getColor(R.color.on_brand)
        indexPaint.color = context.getColor(R.color.on_brand)
        labelPaint.color = context.getColor(R.color.ink_primary)
        emptyPaint.color = context.getColor(R.color.ink_secondary)
        currentPaint.color = context.getColor(R.color.warn)
        currentTextPaint.color = context.getColor(R.color.on_error)
        invalidate()
    }

    /**
     * 设置要展示的站点（仅带坐标的会被绘制）。
     * @param spots 站点列表
     */
    fun setSpots(spots: List<Spot>, offline: Boolean = false) {
        paths = if (offline) emptyList() else MapRouteGeometry.build(emptyList(),spots).paths
        this.spots = spots.take(512).filter { it.hasCoordinate }.sortedBy { it.seq }
        invalidate()
    }

    /**
     * 设置当前位置。
     * @param lat 纬度（null 表示无定位）
     * @param lng 经度
     */
    fun setCurrentLocation(lat: Double?, lng: Double?) {
        this.currentLat = lat
        this.currentLng = lng
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), bgPaint)

        val drawable = spots
        if (drawable.isEmpty()) {
            val paint = TextPaint(emptyPaint).apply { textAlign = Paint.Align.LEFT }
            val available = (width - resources.getDimension(R.dimen.space_16)*2).toInt().coerceAtLeast(1)
            val text = "暂无带坐标的景点"
            val layout = StaticLayout.Builder.obtain(text,0,text.length,paint,available).setAlignment(Layout.Alignment.ALIGN_CENTER).build()
            canvas.save(); canvas.translate((width-available)/2f,(height-layout.height)/2f); layout.draw(canvas); canvas.restore()
            return
        }

        // Fixed geometry padding in dp: a tier change never changes the projected viewport.
        val padding = resources.getDimension(R.dimen.map_glyph_min)
        val usableLeft = padding
        val usableTop = padding
        val usableRight = width - padding
        val usableBottom = height - padding

        // 计算经纬度包围盒
        var minLat = drawable.first().lat
        var maxLat = drawable.first().lat
        var minLng = drawable.first().lng
        var maxLng = drawable.first().lng
        for (spot in drawable) {
            minLat = min(minLat, spot.lat)
            maxLat = max(maxLat, spot.lat)
            minLng = min(minLng, spot.lng)
            maxLng = max(maxLng, spot.lng)
        }
        currentLat?.let { minLat = min(minLat, it); maxLat = max(maxLat, it) }
        currentLng?.let { minLng = min(minLng, it); maxLng = max(maxLng, it) }

        val spanLat = max(maxLat - minLat, 1e-6)
        val spanLng = max(maxLng - minLng, 1e-6)

        fun projectX(lng: Double): Float =
            (usableLeft + ((lng - minLng) / spanLng) * (usableRight - usableLeft)).toFloat()

        fun projectY(lat: Double): Float =
            (usableBottom - ((lat - minLat) / spanLat) * (usableBottom - usableTop)).toFloat()

        // 折线
        paths.forEach { segment ->
            val path = Path()
            segment.points.forEachIndexed { index, point ->
                val x = projectX(point.lng)
                val y = projectY(point.lat)
                if (index == 0) path.moveTo(x, y) else path.lineTo(x, y)
            }
            canvas.drawPath(path, linePaint)
        }

        // Reserve every visible plate before placing any decorative name.
        val stationGlyphs=drawable.map { spot ->
            val number=spot.seq.toString()
            val frame=GlyphFrame.measure(indexPaint.measureText(number),indexPaint.ascent(),indexPaint.descent(),
                resources.getDimension(R.dimen.map_glyph_padding),resources.getDimension(R.dimen.map_badge_visual_min))
            spot to MapGlyph(projectX(spot.lng),projectY(spot.lat),frame)
        }
        val locationLat=currentLat;val locationLng=currentLng
        val currentGlyph=if(locationLat!=null && locationLng!=null) {
            val frame=GlyphFrame.measure(currentTextPaint.measureText("我"),currentTextPaint.ascent(),currentTextPaint.descent(),
                resources.getDimension(R.dimen.map_glyph_padding),resources.getDimension(R.dimen.map_glyph_min))
            MapGlyph(projectX(locationLng),projectY(locationLat),frame)
        }else null
        stationGlyphs.forEach { (spot,glyph) ->
            val x=glyph.x;val y=glyph.y;val frame=glyph.frame
            val corner=resources.getDimension(R.dimen.space_8)
            canvas.drawRoundRect(x-frame.width/2f,y-frame.height/2f,x+frame.width/2f,y+frame.height/2f,corner,corner,dotPaint)
            canvas.drawRoundRect(x-frame.width/2f,y-frame.height/2f,x+frame.width/2f,y+frame.height/2f,corner,corner,dotRingPaint)
            canvas.drawText(spot.seq.toString(),x,y-frame.height/2f+frame.baseline,indexPaint)
        }
        val occupied=stationGlyphs.map {it.second.bounds}.toMutableList()
        currentGlyph?.let {occupied.add(it.bounds)}
        val inset=resources.getDimension(R.dimen.space_8)
        if(width>=inset*2 && height>=inset*2) {
            val viewport=GlyphRect(inset,inset,width-inset,height-inset)
            stationGlyphs.forEach { (spot,glyph) ->
                // Omit only the entire crowded decorative name; complete station facts stay in the list.
                MapLabelLayout.place(labelPaint.measureText(spot.name),labelPaint.ascent(),labelPaint.descent(),
                    glyph.bounds,viewport,occupied,inset)?.let {placement ->
                    canvas.drawText(spot.name,placement.centerX,placement.baseline,labelPaint)
                    occupied.add(placement.bounds)
                }
            }
        }

        // 当前位置
        currentGlyph?.let {glyph ->
            val x=glyph.x;val y=glyph.y;val frame=glyph.frame
            val corner=resources.getDimension(R.dimen.space_8)
            canvas.drawRoundRect(x-frame.width/2f,y-frame.height/2f,x+frame.width/2f,y+frame.height/2f,corner,corner,currentPaint)
            canvas.drawText("我",x,y-frame.height/2f+frame.baseline,currentTextPaint)
        }
    }
}
