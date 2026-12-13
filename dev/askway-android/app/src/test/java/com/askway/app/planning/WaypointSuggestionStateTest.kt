package com.askway.app.planning

import com.askway.app.data.*
import com.askway.app.data.dto.*
import com.google.gson.Gson
import com.google.gson.JsonParser
import java.io.IOException
import kotlinx.coroutines.*
import org.junit.Assert.*
import org.junit.Test

/** Real repository and editor behavior; only the remote transport is controlled. */
class WaypointSuggestionStateTest {
    private val session = SessionContext(SessionScope.of("https://synthetic.example", "g4-user"), "synthetic-token", "account", 7)
    private fun anchors() = listOf(
        RouteStopDto("o", "ORIGIN", "合成起点", CoordinateDto(22.0, 113.0), source = "MAP_PICK"),
        RouteStopDto("w", "WAYPOINT", "已确认锚点", CoordinateDto(22.1, 113.1), source = "POI_SEARCH", stayMinutes = 17),
        RouteStopDto("d", "DESTINATION", "合成终点", CoordinateDto(22.3, 113.3), source = "MAP_PICK")
    )
    private fun suggestion(id: String = "s1", lat: Double = 22.05) = WaypointSuggestionDto(
        suggestionId = id, stop = RouteStopDto("suggested-$id", "WAYPOINT", "合成自有景点 $id",
            CoordinateDto(lat, 113.05), source = "LIBRARY", attractionId = "owned-$id"),
        afterStopId = "o", beforeStopId = "w", stageIndex = 0, reason = "顺路", deltaMinutes = 12.0,
        estimated = true, warnings = listOf("费用资料未知")
    )
    private fun suggestionSet(items: List<WaypointSuggestionDto> = listOf(suggestion())) = WaypointSuggestionSetDto(
        suggestionSetId = "set-1", conditionKey = "condition-key", basePlanKey = "base-plan-key",
        expiresAt = "2099-01-01T00:00:00.000Z", items = items, complete = true, coarseCandidates = 3, attemptedTrials = 1
    )
    private fun itinerary(points: List<RouteStopDto>, mode: String, receipt: String = "base-receipt") = ItineraryDto(
        status = "OK", planReceipt = receipt, validation = ValidationDto(passed = true), routeComplete = true,
        routeStops = points, waypointMode = mode, origin = points.first().point(), destination = points.last().point(),
        stayEvents = points.withIndex().filter { it.value.stayMinutes > 0 }.map { StayEventDto(it.value.stopId, it.index - 1, it.value.stayMinutes) }
    )
    private inner class Api(mode: String = "MIXED") : PlanningApi, WaypointSuggestionApi {
        var current = ConditionViewDto(PreferenceDto(prefId = "pref-1", userId = "g4-user", status = "CONFIRMED",
            routeStops = anchors(), waypointMode = mode, updatedAt = "initial"))
        private val original = current.preference
        var journey = "journey-1"
        var suggestions = suggestionSet()
        var suggestionGate: CompletableDeferred<Unit>? = null
        var ignoreSuggestionCancellation = false
        var suggestionNeverReturns = false
        var latestUnavailable = false
        var recomputeGate: CompletableDeferred<Unit>? = null
        var ignoreRecomputeCancellation = false
        var recomputeFailure: Throwable? = null
        var adoptGate: CompletableDeferred<Unit>? = null
        var adoptFailure: Throwable? = null
        var suggestFailure: Throwable? = null
        var after = itinerary(anchors(), mode)
        val suggestionRequests = mutableListOf<WaypointSuggestionsRequest>()
        val conditionPatches = mutableListOf<RouteStopsConditionRequest>()
        val fields = mutableListOf<DialogFieldRequest>()
        val recomputes = mutableListOf<RecomputeRequest>()
        val adoptions = mutableListOf<AdoptRequest>()
        val saves = mutableListOf<SaveTripRequest>()
        override suspend fun waypointSuggestions(body: WaypointSuggestionsRequest): ApiResponse<WaypointSuggestionSetDto> {
            suggestionRequests += body
            suggestFailure?.let { throw it }
            val response = suggestions; val gate = suggestionGate
            if (suggestionNeverReturns) awaitCancellation()
            if (ignoreSuggestionCancellation) withContext(NonCancellable) { gate?.await() } else gate?.await()
            return ApiResponse(code = 0, data = response)
        }
        override suspend fun updateRouteSelection(body: RouteStopsConditionRequest): ApiResponse<ConditionViewDto> {
            conditionPatches += body
            current = ConditionViewDto(current.preference.copy(routeStops = body.routeStops, waypointMode = body.waypointMode,
                status = "DRAFT", updatedAt = "patched"))
            return ApiResponse(code = 0, data = current)
        }
        override suspend fun draft() = ApiResponse(code = 0, data = PlanningDraftDto(journey, "合成旅行", current))
        override suspend fun newPlanning(body: NewPlanningRequest): ApiResponse<PlanningDraftDto> {
            journey = "journey-2"; current = ConditionViewDto(current.preference.copy(prefId = "pref-2", status = "DRAFT"))
            return draft()
        }
        override suspend fun condition() = ApiResponse(code = 0, data = current)
        override suspend fun message(body: DialogMessageRequest) = ApiResponse(code = 0, data = DialogReplyDto(current.preference))
        override suspend fun field(body: DialogFieldRequest): ApiResponse<DialogReplyDto> {
            fields += body; current = ConditionViewDto(current.preference.copy(budgetAmount = 50, updatedAt = "edited", status = "DRAFT"))
            return message(DialogMessageRequest(""))
        }
        override suspend fun confirm(body: Map<String, String>) = ApiResponse(code = 0, data = current)
        override suspend fun generate(body: Map<String, String>) = ApiResponse(code = 0, data = itinerary(current.preference.routeStops!!, current.preference.waypointMode))
        override suspend fun recompute(body: RecomputeRequest): ApiResponse<RecomputeDto> {
            recomputes += body; recomputeFailure?.let { throw it }; val gate = recomputeGate
            if (ignoreRecomputeCancellation) withContext(NonCancellable) { gate?.await() } else gate?.await()
            val chosen = body.waypointSuggestion?.let { selection -> suggestions.items.first { it.suggestionId == selection.suggestionId } }
            val points = current.preference.routeStops!!.toMutableList().apply { if(chosen!=null) add(chosen.stageIndex + 1, chosen.stop) }
            after = itinerary(points, current.preference.waypointMode, "")
            return ApiResponse(code = 0, data = RecomputeDto(before = itinerary(current.preference.routeStops!!, current.preference.waypointMode),
                after = after, afterPreference = current.preference.copy(routeStops = points), proposalToken = "signed-proposal",
                changes = listOf("新增合成自有景点", "完整试排增加 12 分钟")))
        }
        override suspend fun adopt(body: AdoptRequest): ApiResponse<AdoptDto> {
            adoptions += body; adoptGate?.await(); adoptFailure?.let { throw it }
            current = ConditionViewDto(current.preference.copy(routeStops = after.routeStops, updatedAt = "adopted"))
            return ApiResponse(code = 0, data = AdoptDto(after.copy(planReceipt = "adopted-proof"), current.preference, "adopted-proof", "undo-proof"))
        }
        override suspend fun undo(body: UndoRequest): ApiResponse<RecomputeDto> {
            current = ConditionViewDto(original)
            return ApiResponse(code = 0, data = RecomputeDto(after = itinerary(original.routeStops!!, original.waypointMode, "restored-proof"),
                afterPreference = original, planReceipt = "restored-proof"))
        }
        override suspend fun save(body: SaveTripRequest): ApiResponse<SaveResponseDto> {
            saves += body; return ApiResponse(code = 0, data = SaveResponseDto(status = "SAVED", versionId = "version-2", versionNo = 2, created = true))
        }
        override suspend fun latest(): ApiResponse<TripLatestDto> = if(latestUnavailable) ApiResponse(code = 500,message = "保存版本读取失败") else
            ApiResponse(code = 0, data = TripLatestDto(version = TripVersionDto(versionId = "version-1", userId = "g4-user", versionNo = 1)))
        override suspend fun attractions() = ApiResponse(code = 0, data = AttractionListDto())
    }
    private suspend fun ready(api: Api = Api(), current: () -> Boolean = { true }) = PlanningRepository(api, session, api, current).also {
        assertTrue(it.loadDraft() is PlanningOutcome.Data); assertTrue(it.generate() is PlanningOutcome.Data)
    }

    @Test fun viewingSuggestionsKeepsPrimaryFactsProofAndSavePermission() = runBlocking {
        val repository = ready(); val before = repository.state
        assertTrue(repository.requestWaypointSuggestions() is PlanningOutcome.Data)
        assertEquals(listOf("s1"), repository.waypointSuggestions.items.map { it.suggestionId })
        assertSame(before.plan, repository.state.plan); assertEquals(before.condition, repository.state.condition)
        assertTrue(repository.state.canSave); assertNull(repository.state.busy); assertNull(repository.state.preview)
    }
    @Test fun manualModeNeverCallsTheRecommendationApi() = runBlocking {
        val api = Api("MANUAL"); val repository = ready(api)
        assertFalse(repository.requestWaypointSuggestions() is PlanningOutcome.Data)
        assertTrue(api.suggestionRequests.isEmpty()); assertTrue(repository.waypointSuggestions.items.isEmpty())
        assertTrue(repository.state.canSave)
    }
    @Test fun autoAndMixedKeepAllExistingAnchorsAndTheirSeventeenMinuteStay() = runBlocking {
        for (mode in listOf("AUTO", "MIXED")) {
            val repository = ready(Api(mode)); repository.requestWaypointSuggestions()
            assertEquals(listOf("o", "w", "d"), repository.state.plan!!.routeStops!!.map { it.stopId })
            assertEquals(17, repository.state.plan!!.routeStops!![1].stayMinutes)
            assertEquals(mode, repository.state.plan!!.waypointMode)
            assertEquals(1, repository.waypointSuggestions.items.size)
        }
    }
    @Test fun identicalInflightQueriesMergeAndDoNotBlockSaving() = runBlocking {
        val api = Api().apply { suggestionGate = CompletableDeferred() }; val repository = ready(api)
        val first = async { repository.requestWaypointSuggestions() }; yield()
        val second = async { repository.requestWaypointSuggestions() }; yield()
        assertTrue(repository.waypointSuggestions.busy); assertNull(repository.state.busy); assertTrue(repository.state.canSave)
        assertTrue(repository.save() is PlanningOutcome.Data)
        assertEquals(SaveTripRequest(planReceipt = "base-receipt", expectedVersionNo = 1), api.saves.single())
        api.suggestionGate!!.complete(Unit)
        assertTrue(first.await() is PlanningOutcome.Data); assertTrue(second.await() is PlanningOutcome.Data)
        assertEquals(1, api.suggestionRequests.size); assertEquals(1, repository.waypointSuggestions.items.size)
    }
    @Test fun ignoreCancelsAndFencesALateSuggestionResponseWithoutChangingPrimaryState() = runBlocking {
        val api = Api().apply { suggestionGate = CompletableDeferred(); ignoreSuggestionCancellation = true }
        val repository = ready(api); val before = repository.state
        val late = async { repository.requestWaypointSuggestions() }; yield()
        assertTrue(repository.ignoreWaypointSuggestions()); api.suggestionGate!!.complete(Unit); late.join()
        assertEquals("IGNORED", repository.waypointSuggestions.status); assertTrue(repository.waypointSuggestions.items.isEmpty())
        assertSame(before.plan, repository.state.plan); assertEquals(before.condition, repository.state.condition); assertTrue(repository.state.canSave)
    }
    @Test fun ignoredListStaysEmptyAcrossReadsUntilAnotherExplicitQuery() = runBlocking {
        val api = Api(); val repository = ready(api); repository.requestWaypointSuggestions(); repository.ignoreWaypointSuggestions()
        repeat(3) { assertTrue(repository.waypointSuggestions.items.isEmpty()); assertTrue(repository.state.canSave) }
        assertEquals(1, api.suggestionRequests.size)
        assertTrue(repository.requestWaypointSuggestions() is PlanningOutcome.Data)
        assertEquals(2, api.suggestionRequests.size); assertEquals(1, repository.waypointSuggestions.items.size)
    }
    @Test fun removingOneUnacceptedItemPreservesTheOtherItemsAndPrimaryProof() = runBlocking {
        val api = Api().apply { suggestions = suggestionSet(listOf(suggestion(), suggestion("s2", 22.06), suggestion("s3", 22.07))) }
        val repository = ready(api); repository.requestWaypointSuggestions(); val before = repository.state.plan
        assertTrue(repository.removeWaypointSuggestion("s2"))
        assertEquals(listOf("s1", "s3"), repository.waypointSuggestions.items.map { it.suggestionId }); assertSame(before, repository.state.plan)
        assertFalse(repository.previewWaypointSuggestion("s2") is PlanningOutcome.Data); assertTrue(api.recomputes.isEmpty())
    }
    @Test fun selectionUsesOnlySuggestionIdsInTheExistingCompareAdoptUndoSaveChain() = runBlocking {
        val api = Api(); val repository = ready(api); repository.requestWaypointSuggestions(); val before = repository.state.plan
        assertTrue(repository.previewWaypointSuggestion("s1") is PlanningOutcome.Data)
        assertEquals(RecomputeRequest("base-receipt", waypointSuggestion = WaypointSuggestionSelectionDto("set-1", "s1")), api.recomputes.single())
        assertSame(before, repository.state.plan); assertEquals(4, repository.state.preview!!.after.routeStops!!.size)
        assertEquals("完整试排增加 12 分钟", repository.state.preview!!.changes.last())
        assertTrue(repository.adopt() is PlanningOutcome.Data); assertEquals(4, repository.state.plan!!.routeStops!!.size)
        assertEquals(0, repository.state.plan!!.routeStops!![1].stayMinutes); assertEquals("adopted-proof", repository.state.plan!!.planReceipt)
        assertTrue(repository.waypointSuggestions.items.isEmpty()); assertTrue(repository.state.canSave)
        assertTrue(repository.undo() is PlanningOutcome.Data)
        assertEquals(anchors(), repository.state.plan!!.routeStops); assertEquals("MIXED", repository.state.plan!!.waypointMode)
        assertTrue(repository.waypointSuggestions.items.isEmpty()); assertTrue(repository.save() is PlanningOutcome.Data)
        assertEquals("restored-proof", api.saves.single().planReceipt)
    }
    @Test fun removingTheSelectedSuggestionClearsOnlyItsComparisonAndKeepsPrimaryFacts() = runBlocking {
        val repository = ready(); repository.requestWaypointSuggestions(); val before = repository.state.plan
        repository.previewWaypointSuggestion("s1"); assertNotNull(repository.state.preview)
        assertTrue(repository.removeWaypointSuggestion("s1")); assertNull(repository.state.preview)
        assertSame(before, repository.state.plan); assertTrue(repository.state.canSave); assertTrue(repository.waypointSuggestions.items.isEmpty())
    }
    @Test fun ignoreFencesAComparisonResponseAlreadyInFlight() = runBlocking {
        val api = Api().apply { recomputeGate = CompletableDeferred() }; val repository = ready(api); repository.requestWaypointSuggestions()
        val preview = async { repository.previewWaypointSuggestion("s1") }; yield()
        assertTrue(repository.ignoreWaypointSuggestions()); api.recomputeGate!!.complete(Unit); preview.join()
        assertNull(repository.state.preview); assertNull(repository.state.pending); assertNull(repository.state.busy)
        assertTrue(repository.state.canSave); assertEquals("IGNORED", repository.waypointSuggestions.status)
    }
    @Test fun uncertainAdoptionRetainsProposalAndOriginalRetryTokenWhileIgnoreAndRemoveAreRejected() = runBlocking {
        val api = Api().apply { adoptFailure = IOException("response lost") }; val repository = ready(api)
        repository.requestWaypointSuggestions(); repository.previewWaypointSuggestion("s1"); val proposal = repository.state.preview
        repository.adopt(); assertTrue(repository.state.adoptionUncertain)
        assertFalse(repository.ignoreWaypointSuggestions()); assertFalse(repository.removeWaypointSuggestion("s1"))
        assertSame(proposal, repository.state.preview); assertEquals("signed-proposal", (repository.state.pending as PendingPlanningOperation.Adopt).body.proposalToken)
        api.adoptFailure = null; assertTrue(repository.retry() is PlanningOutcome.Data)
        assertEquals(listOf(AdoptRequest("signed-proposal"), AdoptRequest("signed-proposal")), api.adoptions)
        assertTrue(repository.waypointSuggestions.items.isEmpty()); assertTrue(repository.state.canSave)
    }
    @Test fun conditionCannotBeEditedDuringAdoptionAndAcceptedPointRemovalUsesTheEditorTransaction() = runBlocking {
        val api = Api().apply { adoptGate = CompletableDeferred() }; val repository = ready(api)
        repository.requestWaypointSuggestions(); repository.previewWaypointSuggestion("s1")
        val adoption = async { repository.adopt() }; yield()
        assertFalse(repository.updateRouteSelection(RouteStopsConditionRequest(anchors(), "AUTO")) is PlanningOutcome.Data)
        assertTrue(api.conditionPatches.isEmpty()); assertFalse(repository.ignoreWaypointSuggestions())
        api.adoptGate!!.complete(Unit); assertTrue(adoption.await() is PlanningOutcome.Data)
        val editor = RouteStopEditState(session.scope.key, "pref-1", repository.state.plan!!.routeStops!!, "MIXED") { true }
        assertTrue(editor.remove("suggested-s1")); assertTrue(editor.applySelection { repository.updateRouteSelection(it) })
        assertEquals(anchors(), api.conditionPatches.single().routeStops); assertEquals("MIXED", api.conditionPatches.single().waypointMode)
        assertNull(repository.state.plan); assertTrue(repository.state.needsRegeneration)
    }
    @Test fun modeAndAnchorsCommitTogetherOnceAfterRapidModeChanges() = runBlocking {
        val api = Api(); val repository = ready(api); repository.requestWaypointSuggestions()
        val editor = RouteStopEditState(session.scope.key, "pref-1", anchors(), "MIXED") { true }
        assertTrue(editor.changeMode("AUTO")); assertTrue(editor.changeMode("MANUAL")); assertTrue(editor.changeMode("MIXED"))
        assertEquals(anchors(), editor.stops); assertTrue(api.conditionPatches.isEmpty())
        assertTrue(editor.applySelection { repository.updateRouteSelection(it) })
        assertEquals(listOf(RouteStopsConditionRequest(anchors(), "MIXED")), api.conditionPatches); assertTrue(api.fields.isEmpty())
        assertEquals("MIXED", repository.state.condition!!.preference.waypointMode)
        assertEquals(17, repository.state.condition!!.preference.routeStops!![1].stayMinutes)
        assertTrue(repository.waypointSuggestions.items.isEmpty()); assertNull(repository.state.plan)
    }
    @Test fun changedConditionAndJourneyFenceLateRecommendations() = runBlocking {
        for (newJourney in listOf(false, true)) {
            val api = Api().apply { suggestionGate = CompletableDeferred(); ignoreSuggestionCancellation = true }; val repository = ready(api)
            val late = async { repository.requestWaypointSuggestions() }; yield()
            if (newJourney) repository.newPlanning() else repository.editField("budgetAmount", 50)
            api.suggestionGate!!.complete(Unit); late.join()
            assertTrue(repository.waypointSuggestions.items.isEmpty()); assertFalse(repository.waypointSuggestions.busy)
            assertNull(repository.state.plan); assertTrue(repository.state.needsRegeneration || newJourney)
        }
    }
    @Test fun switchedOwnerCannotReceiveThePreviousOwnersResults() = runBlocking {
        var active = true; val api = Api().apply { suggestionGate = CompletableDeferred() }; val repository = ready(api) { active }
        val late = async { repository.requestWaypointSuggestions() }; yield(); active = false
        api.suggestionGate!!.complete(Unit); late.await()
        assertTrue(repository.waypointSuggestions.items.isEmpty()); assertFalse(repository.waypointSuggestions.busy)
    }
    @Test fun regenerationOfTheSamePreferenceWithANewReceiptInvalidatesTheOldSet() = runBlocking {
        val repository = ready(); repository.requestWaypointSuggestions()
        assertTrue(repository.generate() is PlanningOutcome.Data)
        assertTrue(repository.waypointSuggestions.items.isEmpty()); assertFalse(repository.previewWaypointSuggestion("s1") is PlanningOutcome.Data)
    }
    @Test fun emptyBoundedResultsAndReadFailureNeverInvalidateThePrimaryPlan() = runBlocking {
        val api = Api().apply { suggestions = suggestionSet(emptyList()).copy(reasons = listOf("TIMEOUT"), complete = false) }
        val repository = ready(api); val before = repository.state.plan
        assertTrue(repository.requestWaypointSuggestions() is PlanningOutcome.Data); assertTrue(repository.waypointSuggestions.items.isEmpty())
        assertEquals(listOf("TIMEOUT"), repository.waypointSuggestions.result!!.reasons); assertTrue(repository.state.canSave)
        api.suggestFailure = IOException("synthetic failure"); assertTrue(repository.requestWaypointSuggestions() is PlanningOutcome.Failure)
        assertSame(before, repository.state.plan); assertTrue(repository.state.canSave); assertFalse(repository.state.uncertain)
    }
    @Test fun expiredMalformedOrMismatchedIntervalsCannotBecomeSelectableSuggestions() = runBlocking {
        val malformed = listOf(
            suggestionSet().copy(expiresAt = "2000-01-01T00:00:00.000Z"),
            suggestionSet().copy(conditionKey = ""),
            suggestionSet(listOf(suggestion().copy(beforeStopId = "d"))),
            suggestionSet(listOf(suggestion().copy(deltaMinutes = Double.NaN))),
            suggestionSet(listOf(suggestion().copy(stop = suggestion().stop.copy(verified = true)))),
            suggestionSet(listOf(suggestion(), suggestion(), suggestion(), suggestion()))
        )
        for (response in malformed) {
            val api = Api().apply { suggestions = response }; val repository = ready(api)
            assertFalse(repository.requestWaypointSuggestions() is PlanningOutcome.Data)
            assertTrue(repository.waypointSuggestions.items.isEmpty()); assertTrue(repository.state.canSave)
        }
    }
    @Test fun unsupportedEditorModeCannotSilentlyBecomeManualOrWriteAnyCondition() = runBlocking {
        val editor = RouteStopEditState("owner", "pref", anchors(), "UNKNOWN") { true }; var writes = 0
        assertFalse(editor.changeMode("MANUAL")); assertFalse(editor.applySelection { writes++; PlanningOutcome.Data(Unit) })
        assertEquals(0, writes); assertEquals("UNKNOWN", editor.waypointMode); assertEquals(anchors(), editor.stops)
    }
    @Test fun requestWhitelistsContainOnlyTheProofSelectionIdsOrFinalConfirmedFacts() {
        val gson = Gson()
        val recompute = JsonParser.parseString(gson.toJson(RecomputeRequest("base-receipt", waypointSuggestion = WaypointSuggestionSelectionDto("set-1", "s1")))).asJsonObject
        assertEquals(setOf("basePlanReceipt", "waypointSuggestion"), recompute.keySet())
        assertEquals(setOf("suggestionSetId", "suggestionId"), recompute.getAsJsonObject("waypointSuggestion").keySet())
        val patch = JsonParser.parseString(gson.toJson(RouteStopsConditionRequest(anchors(), "AUTO"))).asJsonObject
        assertEquals(setOf("routeStops", "waypointMode"), patch.keySet())
        assertEquals("AUTO", patch.get("waypointMode").asString); assertFalse(patch.toString().contains("suggestionId"))
    }
    @Test fun missingSavedVersionBaselineDoesNotDisableViewingAConfirmedValidPlan() = runBlocking {
        val api = Api().apply { latestUnavailable = true }; val repository = ready(api)
        assertNull(repository.state.latestVersionNo); assertFalse(repository.state.canSave)
        assertTrue(repository.requestWaypointSuggestions() is PlanningOutcome.Data)
        assertEquals(1, repository.waypointSuggestions.items.size)
        assertNull(repository.state.latestVersionNo); assertFalse(repository.state.canSave)
    }
    @Test fun explicitNullResponseArraysAndWarningEntriesCannotBePresentedAsValidSuggestions() = runBlocking {
        val gson = Gson()
        for (field in listOf("items", "reasons", "warnings", "warning-entry")) {
            val payload = gson.toJsonTree(suggestionSet()).asJsonObject
            when(field) {
                "warnings" -> payload.getAsJsonArray("items")[0].asJsonObject.add("warnings",JsonParser.parseString("null"))
                "warning-entry" -> payload.getAsJsonArray("items")[0].asJsonObject.add("warnings",JsonParser.parseString("[null]"))
                else -> payload.add(field,JsonParser.parseString("null"))
            }
            val api = Api().apply { suggestions = gson.fromJson(payload,WaypointSuggestionSetDto::class.java) }; val repository = ready(api)
            assertFalse("explicit $field null must reject the response",repository.requestWaypointSuggestions() is PlanningOutcome.Data)
            assertTrue(repository.waypointSuggestions.items.isEmpty()); assertTrue(repository.state.canSave)
        }
    }
    @Test fun displayReasonsWarningsAndStopIdentitiesHaveIndependentBounds() = runBlocking {
        val bad = listOf(
            suggestionSet().copy(reasons=listOf("UNKNOWN_REASON")),
            suggestionSet(listOf(suggestion().copy(reason="r".repeat(257)))),
            suggestionSet(listOf(suggestion().copy(warnings=List(33){"warning"}))),
            suggestionSet(listOf(suggestion().copy(warnings=listOf("w".repeat(513))))),
            suggestionSet(listOf(suggestion(),suggestion("s2",22.06).copy(stop=suggestion("s2",22.06).stop.copy(stopId="suggested-s1"))))
        )
        for (data in bad) {
            val api = Api().apply { suggestions=data }; val repository = ready(api)
            assertFalse(repository.requestWaypointSuggestions() is PlanningOutcome.Data)
            assertTrue(repository.waypointSuggestions.items.isEmpty()); assertTrue(repository.state.canSave)
        }
        val boundary = Api().apply { suggestions=suggestionSet(listOf(suggestion().copy(reason="r".repeat(256),warnings=List(32){"w".repeat(512)}))) }
        assertTrue(ready(boundary).requestWaypointSuggestions() is PlanningOutcome.Data)
    }
    @Test fun malformedGsonResponseArrivingAfterIgnoreCannotReplaceANewerValidSet() = runBlocking {
        val gson=Gson(); val payload=gson.toJsonTree(suggestionSet()).asJsonObject.apply {add("items",JsonParser.parseString("null"))}
        val gate=CompletableDeferred<Unit>(); val api=Api().apply {suggestions=gson.fromJson(payload,WaypointSuggestionSetDto::class.java);suggestionGate=gate;ignoreSuggestionCancellation=true}
        val repository=ready(api); val late=async {repository.requestWaypointSuggestions()};yield()
        assertTrue(repository.ignoreWaypointSuggestions());api.suggestions=suggestionSet();api.suggestionGate=null
        assertTrue(repository.requestWaypointSuggestions() is PlanningOutcome.Data)
        gate.complete(Unit);late.join()
        assertEquals(listOf("s1"),repository.waypointSuggestions.items.map {it.suggestionId});assertEquals("READY",repository.waypointSuggestions.status)
    }
    @Test fun recommendationWaitHasAnIndependentBoundAndNeverLeavesPrimaryPlanningBusy() = runBlocking {
        val repository=ready(Api().apply {suggestionNeverReturns=true})
        val pending=async {repository.requestWaypointSuggestions()}
        val outcome=withTimeoutOrNull(7_000) {pending.await()}
        if(outcome==null) {pending.cancel();pending.join()}
        assertNotNull("recommendation must finish its client wait before seven seconds",outcome)
        assertTrue(outcome is PlanningOutcome.Failure);assertFalse(repository.waypointSuggestions.busy)
        assertNull(repository.state.busy);assertTrue(repository.state.canSave)
    }
    @Test fun aLateCancelledComparisonCannotRemoveTheCancellationHandleOfTheNextPreview() = runBlocking {
        val firstGate=CompletableDeferred<Unit>();val nextGate=CompletableDeferred<Unit>()
        val api=Api().apply {recomputeGate=firstGate;ignoreRecomputeCancellation=true};val repository=ready(api)
        repository.requestWaypointSuggestions();val first=async {repository.previewWaypointSuggestion("s1")};yield()
        assertTrue(repository.ignoreWaypointSuggestions());repository.requestWaypointSuggestions();api.recomputeGate=nextGate
        val next=async {repository.previewWaypointSuggestion("s1")};yield();firstGate.complete(Unit);first.join()
        val ignoredNext=repository.ignoreWaypointSuggestions();nextGate.complete(Unit);next.join()
        assertTrue("the next preview must remain cancellable after the old preview finishes",ignoredNext)
        assertNull(repository.state.preview);assertTrue(repository.state.canSave)
    }
    @Test fun ignoringAReadOnlyPreviewRetryCancelsAndFencesItsLateComparison() = runBlocking {
        val api=Api().apply {recomputeFailure=IOException("preview response lost")};val repository=ready(api)
        repository.requestWaypointSuggestions();repository.previewWaypointSuggestion("s1")
        assertTrue(repository.state.pending is PendingPlanningOperation.Preview);assertFalse(repository.state.uncertain)
        val gate=CompletableDeferred<Unit>();api.recomputeFailure=null;api.recomputeGate=gate;api.ignoreRecomputeCancellation=true
        val retry=async {repository.retry()};yield();val ignored=repository.ignoreWaypointSuggestions();gate.complete(Unit);retry.join()
        assertTrue(ignored);assertNull(repository.state.preview);assertNull(repository.state.pending);assertTrue(repository.state.canSave)
    }
    @Test fun ignoringSuggestionsKeepsAnUnrelatedExistingRouteComparison() = runBlocking {
        val repository=ready();repository.requestWaypointSuggestions()
        assertTrue(repository.preview(RecomputeOverrides(routeSelection=RouteSelectionDto(1,"synthetic-alternative"))) is PlanningOutcome.Data)
        val unrelated=repository.state.preview
        assertTrue(repository.ignoreWaypointSuggestions());assertSame(unrelated,repository.state.preview)
        assertTrue(repository.waypointSuggestions.items.isEmpty())
    }
    @Test fun ambiguousSuggestionAndRouteSelectionIntentsAreRejectedBeforeRemoteRecompute() = runBlocking {
        val api=Api();val repository=ready(api);repository.requestWaypointSuggestions();val before=repository.state.plan
        assertFalse(repository.preview(RecomputeOverrides(routeSelection=RouteSelectionDto(1,"alternative"),
            waypointSuggestion=WaypointSuggestionSelectionDto("set-1","s1"))) is PlanningOutcome.Data)
        assertTrue(api.recomputes.isEmpty());assertSame(before,repository.state.plan)
    }
}
