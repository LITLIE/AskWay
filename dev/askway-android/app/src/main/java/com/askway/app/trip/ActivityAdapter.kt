package com.askway.app.trip

import com.askway.app.ui.typography.AppTypography
import com.askway.app.ui.typography.TextRole

import android.view.LayoutInflater
import android.view.ViewGroup
import androidx.recyclerview.widget.RecyclerView
import com.askway.app.databinding.ItemActivityBinding
import com.askway.app.data.dto.TripLegDto

/**
 * ActivityAdapter —— 行程执行步骤列表适配器。
 *
 * 每项展示：序号、景点名、预计时间/停留、费用/交通、入选理由，以及「标记到达」「播放讲解」操作。
 *
 * @param listener 交互回调
 */
class ActivityAdapter(
    private val listener: Listener
) : RecyclerView.Adapter<ActivityAdapter.ViewHolder>() {

    /** 交互回调。 */
    interface Listener {
        /** 切换到达状态。 */
        fun onToggleArrived(spot: Spot)

        /** 播放该景点讲解。 */
        fun onPlay(spot: Spot)
        fun onComplete(spot: Spot) { }
        fun onRoute(spot: Spot) { }
    }

    private var spots: List<Spot> = emptyList()
    private var arrivedIds: Set<String> = emptySet()
    private var playedIds: Set<String> = emptySet()
    private var completedIds: Set<String> = emptySet()
    var legs: List<TripLegDto> = emptyList()
    var timeZone: String? = null
    var routeEstimatesAvailable: Boolean = true

    /**
     * 提交数据。
     * @param list 站点列表
     * @param arrived 已到达的 activityId 集合
     * @param played 已播的 activityId 集合
     */
    fun submit(list: List<Spot>, arrived: Set<String>, played: Set<String>, completed: Set<String> = emptySet()) {
        spots = list
        arrivedIds = arrived
        playedIds = played
        completedIds = completed
        notifyDataSetChanged()
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): ViewHolder {
        val binding = ItemActivityBinding.inflate(
            LayoutInflater.from(parent.context), parent, false
        )
        return ViewHolder(binding)
    }

    override fun getItemCount(): Int = spots.size

    override fun onBindViewHolder(holder: ViewHolder, position: Int) {
        holder.bind(spots[position])
    }

    /** 列表项 ViewHolder。 */
    inner class ViewHolder(private val binding: ItemActivityBinding) :
        RecyclerView.ViewHolder(binding.root) {

        /** 绑定一个站点。 */
        fun bind(spot: Spot) {
            AppTypography.applyTree(binding.root)
            binding.tvSeq.text = spot.seq.toString()
            binding.tvName.text = spot.name

            val arriveText = if (routeEstimatesAvailable) TimeFormat.isoToLocalHm(spot.plannedArrive,timeZone) else null
            binding.tvTime.text = if (arriveText != null) {
                "预计 $arriveText 到达 · 停留 ${spot.stayDurationMin} 分钟"
            } else {
                "停留 ${spot.stayDurationMin} 分钟"
            }

            val feeText = if (spot.feeState == "KNOWN") {
                if (spot.estFee == 0) "已知免费" else "${spot.estFee} 元"
            } else if (spot.estFee > 0) "估计 ${spot.estFee} 元（待核实）" else "待核实"
            val legText = if (routeEstimatesAvailable && spot.legRouteTimeSec > 0) {
                "${legModeLabel(spot.legMode)} ${spot.legRouteTimeSec / 60} 分钟"
            } else {
                legModeLabel(spot.legMode)
            }
            binding.tvMeta.text = "费用 $feeText · 到达方式 $legText · 点击查看此段"
            binding.tvMeta.setOnClickListener { listener.onRoute(spot) }

            binding.tvReason.text = buildList {
                if (spot.reason.isNotBlank()) add(spot.reason)
                add(if (spot.openInfoUnknown) "开放信息待核实：${spot.openInfoText}" else "开放：${spot.openInfoText}")
                if (spot.waitMinutes > 0 && routeEstimatesAvailable) add("预计等待 ${spot.waitMinutes} 分钟")
                if (spot.feeInfoText.isNotBlank()) add(spot.feeInfoText)
                if (spot.safetyNote.isNotBlank()) add("安全提示：${spot.safetyNote}")
                if (routeEstimatesAvailable) legs.firstOrNull { it.seq == spot.seq }?.let { add(RouteDetails.describe(it)) }
                if (!spot.verified) add("景点资料尚未完成实地核验")
                addAll(spot.notices)
            }.distinct().joinToString("\n")

            val isArrived = arrivedIds.contains(spot.activityId)
            binding.btnArrived.text = if (isArrived) "撤销到达" else "标记到达"
            binding.btnArrived.isEnabled = true
            binding.btnArrived.setOnClickListener { listener.onToggleArrived(spot) }
            binding.btnCompleted.text = if (spot.activityId in completedIds) "撤销完成" else if (isArrived) "游览完成" else "尚未到达"
            binding.btnCompleted.isEnabled = isArrived
            binding.btnCompleted.setOnClickListener { listener.onComplete(spot) }

            val isPlayed = playedIds.contains(spot.activityId)
            binding.btnPlay.text = if (isPlayed) "重播讲解" else "播放讲解"
            binding.btnPlay.setOnClickListener { listener.onPlay(spot) }
        }
    }

    private fun legModeLabel(mode: String) = com.askway.app.data.dto.TravelModes.label(mode)
}
