package com.askway.app.trip

import com.askway.app.data.dto.*
import org.junit.Assert.*
import org.junit.Test

class RouteStepInstructionTest {
    private fun described(step:RouteStepDto)=RouteDetails.describe(TripLegDto(steps=listOf(step),mode="DRIVE"))
    @Test fun missingProviderInstructionStillNamesRightTurnInChinese() {
        val text=described(RouteStepDto(roadName="丁香路",maneuver="RIGHT",distanceMeters=120))
        assertTrue(text.contains("右转"));assertTrue(text.contains("丁香路"));assertTrue(text.contains("120 米"))
    }
    @Test fun missingProviderInstructionStillNamesUTurn() {
        assertTrue(described(RouteStepDto(maneuver="UTURN")).contains("掉头"))
    }
    @Test fun actionCaptionPreservesOriginalProviderInstruction() {
        val original="沿校内道路继续行驶。";val text=described(RouteStepDto(instruction=original,maneuver="LEFT"))
        assertTrue(text.contains(original));assertTrue(text.contains("左转"))
    }
    @Test fun missingUnknownActionIsExplicitlyUnavailable() {
        assertTrue(described(RouteStepDto(maneuver="UNKNOWN")).contains("方向信息待查询"))
    }
}
