package com.askway.app.trip

import com.askway.app.ui.typography.AppTypography
import com.askway.app.ui.typography.TextRole

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import androidx.recyclerview.widget.RecyclerView
import com.askway.app.databinding.ItemTripCardBinding
import java.util.Locale

class TripCardAdapter(private val listener: Listener) : RecyclerView.Adapter<TripCardAdapter.Holder>() {
    interface Listener {
        fun onOpen(card: JourneyCard, revision: JourneyRevision)
        fun onChooseRevision(card: JourneyCard)
    }
    private var cards: List<JourneyCard> = emptyList()
    var enabled: Boolean = true
    fun submit(items: List<JourneyCard>) { cards = items; notifyDataSetChanged() }
    override fun getItemCount() = cards.size
    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int) =
        Holder(ItemTripCardBinding.inflate(LayoutInflater.from(parent.context), parent, false))
    override fun onBindViewHolder(holder: Holder, position: Int) = holder.bind(cards[position])

    inner class Holder(private val binding: ItemTripCardBinding) : RecyclerView.ViewHolder(binding.root) {
        fun bind(card: JourneyCard) {
            AppTypography.applyTree(binding.root)
            val revision = card.versions.firstOrNull { it.versionId == card.executionVersionId } ?: card.versions.first()
            val summary = revision.summary
            val snapshot = revision.snapshot
            val count = summary.spotCount.takeIf { it > 0 } ?: snapshot?.spots?.size ?: 0
            binding.tvJourneyTitle.text = card.title
            binding.tvJourneyDate.text = card.tripDate?.let { "出行 · $it" }
                ?: if (card.legacy) "早期保存的历史安排，统一归在此处" else "出行日期以保存安排为准"
            AppTypography.apply(binding.tvJourneyDate,if (card.tripDate != null) TextRole.EMPHASIS else TextRole.BODY)
            binding.tvJourneyState.text = (if (card.executionVersionId != null) "正在游览" else "已保存") + " · 修订 ${revision.versionNo}"
            binding.tvJourneySummary.text = buildString {
                append(RouteCountLabel.describe(RouteCountLabel.routePoints(snapshot?.routeStops) ?: revision.routePointCount,count))
                if (summary.routeSnapshotKind == "SELECTION_ONLY" || snapshot?.routeEstimatesAvailable == false) {
                    append(" · 路线时间待查询")
                } else {
                    append(" · 约 ${summary.totalMinutes} 分钟")
                    append("\n费用约 ${String.format(Locale.CHINA, "%.0f", summary.totalFee)} 元")
                    if (!summary.feeComplete) append(" · 部分费用待核实")
                    if (summary.walkComplete != true) append("\n步行统计待核实")
                }
                snapshot?.routeStops?.let { stops ->
                    append("\n${stops.joinToString(" → ") { "${it.name}（${it.visitLabel}）" }}")
                }
                snapshot?.displaySpots?.takeIf { it.isNotEmpty() }?.let { spots ->
                    append("\n${spots.take(3).joinToString(" → ") { it.name }}")
                    if (spots.size > 3) append(" → …")
                }
            }
            val cached = card.versions.count { it.snapshot != null }
            binding.tvJourneyOffline.text = if (cached > 0) "$cached 份安排已保存到本机 · 可恢复游览进度" else "打开后保存到本机，方便旅途中查看"
            binding.btnOpenJourney.text = if (card.executionVersionId != null) "继续游览" else "查看行程"
            binding.btnOpenJourney.isEnabled = enabled
            binding.btnOpenJourney.setOnClickListener { listener.onOpen(card, revision) }
            binding.btnJourneyVersions.text = "历史修订与安排选择（${card.versions.size} 份）"
            binding.btnJourneyVersions.visibility = if (card.versions.size > 1) View.VISIBLE else View.GONE
            binding.btnJourneyVersions.isEnabled = enabled
            binding.btnJourneyVersions.setOnClickListener { listener.onChooseRevision(card) }
        }
    }
}
