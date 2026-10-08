package com.askway.app.data.dto

/** 开放信息（KNOWN / UNKNOWN + 文本）。 */
data class OpenInfoDto(
    val state: String = "UNKNOWN",
    val text: String = ""
)

/** 费用信息（KNOWN / UNKNOWN + 金额 + 文本）。 */
data class FeeInfoDto(
    val state: String = "UNKNOWN",
    val amount: Int = 0,
    val text: String = ""
)

/** 巴士班次信息（known + 文本）。 */
data class BusScheduleDto(
    val known: Boolean = false,
    val text: String = ""
)

/** 景点（后端 Attraction，自有数据，坐标 GCJ-02）。 */
data class AttractionDto(
    val attractionId: String = "",
    val name: String = "",
    val type: String? = null,
    val lat: Double = 0.0,
    val lng: Double = 0.0,
    val coordSystem: String = "GCJ02",
    val stayDurationMin: Int = 0,
    val openInfo: OpenInfoDto = OpenInfoDto(),
    val feeInfo: FeeInfoDto = FeeInfoDto(),
    val coastlineSide: String? = null,
    val shadeNearby: Boolean = false,
    val safetyNote: String = "",
    val busReachable: Boolean = false,
    val busSchedule: BusScheduleDto = BusScheduleDto(),
    val verifyStatus: String = "UNVERIFIED",
    val sourceRefs: List<String> = emptyList()
)

/** 景点列表载荷：{ total, items }。 */
data class AttractionListDto(
    val total: Int = 0,
    val items: List<AttractionDto> = emptyList()
)

/** 讲解内容（后端 GuideContent）。 */
data class GuideDto(
    val contentId: String = "",
    val attractionId: String = "",
    val text: String = "",
    val audioUrl: String = "",
    val triggerRadius: Int = 300,
    val sourceRefs: List<String> = emptyList()
)

/** 讲解列表载荷：{ total, items }。 */
data class GuideListDto(
    val total: Int = 0,
    val items: List<GuideDto> = emptyList()
)
