package com.askway.app.map

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.util.AttributeSet
import android.view.View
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
        color = Color.parseColor("#E8F1F6")
        style = Paint.Style.FILL
    }
    private val linePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#7FB2CC")
        style = Paint.Style.STROKE
        strokeWidth = 4f
        pathEffect = android.graphics.DashPathEffect(floatArrayOf(14f, 10f), 0f)
    }
    private val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#0B6E99")
        style = Paint.Style.FILL
    }
    private val dotRingPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        style = Paint.Style.STROKE
        strokeWidth = 3f
    }
    private val indexPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        textSize = 26f
        textAlign = Paint.Align.CENTER
        isFakeBoldText = true
    }
    private val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#123B52")
        textSize = 24f
        textAlign = Paint.Align.CENTER
    }
    private val currentPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#E5533D")
        style = Paint.Style.FILL
    }
    private val emptyPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#8899A6")
        textSize = 30f
        textAlign = Paint.Align.CENTER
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
            canvas.drawText(
                "暂无带坐标的景点",
                width / 2f,
                height / 2f,
                emptyPaint
            )
            return
        }

        val padding = 64f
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

        // 站点圆点 + 编号 + 名称
        drawable.forEach { spot ->
            val x = projectX(spot.lng)
            val y = projectY(spot.lat)
            canvas.drawCircle(x, y, 26f, dotPaint)
            canvas.drawCircle(x, y, 26f, dotRingPaint)
            canvas.drawText(spot.seq.toString(), x, y + 9f, indexPaint)
            canvas.drawText(spot.name, x, y - 36f, labelPaint)
        }

        // 当前位置
        if (currentLat != null && currentLng != null) {
            val x = projectX(currentLng!!)
            val y = projectY(currentLat!!)
            canvas.drawCircle(x, y, 18f, currentPaint)
            canvas.drawCircle(x, y, 30f, dotRingPaint)
            canvas.drawText("我", x, y + 10f, labelPaint)
        }
    }
}
