package com.askway.app.trip

import com.askway.app.data.ApiResult
import com.askway.app.data.dto.SaveResponseDto
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.async

enum class SavedTripCacheStatus { READY, PARTIAL, UNAVAILABLE }

class SavedTripCache(
    private val expectedUserId: String,
    private val read: suspend (String) -> ApiResult<TripSnapshot?>,
    private val write: suspend (TripSnapshot) -> Unit,
    private val isCurrent: () -> Boolean
) {
    suspend fun downloadForSave(scope: CoroutineScope,saved:SaveResponseDto,
        finished:suspend(SavedTripCacheStatus)->Unit = {}):SavedTripCacheStatus =
        scope.async {
            val status=download(saved)
            finished(status)
            status
        }.await()
    suspend fun download(saved: SaveResponseDto): SavedTripCacheStatus = try {
        withTimeout(12_000L) {
            val id=saved.versionId
            if (!isCurrent() || saved.status!="SAVED" || id.isNullOrBlank() || saved.versionNo==null)
                return@withTimeout SavedTripCacheStatus.UNAVAILABLE
            val result=read(id)
            val snapshot=(result as? ApiResult.Success)?.data
            if (!isCurrent() || snapshot==null || snapshot.userId!=expectedUserId ||
                snapshot.versionId!=id || snapshot.versionNo!=saved.versionNo)
                return@withTimeout SavedTripCacheStatus.UNAVAILABLE
            write(snapshot)
            if (!isCurrent()) SavedTripCacheStatus.UNAVAILABLE
            else if (snapshot.contentWarnings.isEmpty()) SavedTripCacheStatus.READY
            else SavedTripCacheStatus.PARTIAL
        }
    } catch (_: TimeoutCancellationException) {
        SavedTripCacheStatus.UNAVAILABLE
    } catch (cancelled: CancellationException) {
        throw cancelled
    } catch (_: Exception) {
        SavedTripCacheStatus.UNAVAILABLE
    }
}
