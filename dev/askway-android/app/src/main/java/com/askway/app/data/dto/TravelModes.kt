package com.askway.app.data.dto

/** Extend this catalog without relying on a fixed option count. Legacy defaults stay unchanged. */
object TravelModes {
    data class Detail(val value: String,val label: String,val scenario: String,val color: String)
    val details = listOf(
        Detail("WALK","步行","适合短距离游览，请留意步行上限","#087EAB"),
        Detail("BIKE","骑行","适合中短距离，需核实车辆和骑行条件","#8253A1"),
        Detail("BUS","公共交通","需留意班次与接驳步行","#247760"),
        Detail("DRIVE","驾车","需考虑停车；油费与停车费待核实","#BC5C16"),
        Detail("TAXI","打车","按车计费，需考虑人数与行李","#BD426D")
    )
    val defaults = listOf("WALK","BIKE","BUS")
    fun label(value: String) = details.firstOrNull { it.value == value }?.label ?: value
    fun color(value: String) = details.firstOrNull { it.value == value }?.color ?: "#637582"
}
