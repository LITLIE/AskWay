package com.askway.app.trip

import com.askway.app.data.dto.RoutePointDto
import java.net.URLEncoder

data class NavigationLinks(val app: String, val web: String) {
    companion object {
        fun forPoint(point: RoutePointDto, mode: String): NavigationLinks {
            val lat = point.coord.lat; val lng = point.coord.lng
            require(lat.isFinite() && lng.isFinite() && lat in -90.0..90.0 && lng in -180.0..180.0 && (lat != 0.0 || lng != 0.0))
            val name = URLEncoder.encode(point.name, "UTF-8").replace("+", "%20")
            val type = when (mode) { "DRIVE", "TAXI" -> 0; "BIKE" -> 3; "BUS" -> 1; else -> 2 }
            val webMode = when (mode) { "DRIVE", "TAXI" -> "car"; "BIKE" -> "ride"; "BUS" -> "bus"; else -> "walk" }
            return NavigationLinks(
                "androidamap://route?sourceApplication=AskWay&dlat=$lat&dlon=$lng&dname=$name&dev=0&t=$type",
                "https://uri.amap.com/navigation?to=$lng,$lat,$name&mode=$webMode&coordinate=gaode&src=AskWay&callnative=0"
            )
        }
    }
}
