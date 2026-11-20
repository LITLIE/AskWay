package com.askway.app.location

/** Shared labels may also belong to search/edit operations; only location-owned text can recover on a fix. */
class LocationStatusOwner(private val display: (String)->Unit) {
    private var locationOwned=false
    fun location(message: String) { locationOwned=true; display(message) }
    fun other(message: String) { locationOwned=false; display(message) }
    fun recovered(message: String) { if(locationOwned) display(message) }
}
