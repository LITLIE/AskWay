package com.askway.app.data

import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit

/** Immutable endpoint and credential capture prevents a request crossing an account/server switch. */
object ApiClient {
    private val transport = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS).readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(20, TimeUnit.SECONDS).followRedirects(false).followSslRedirects(false).build()

    private fun <T> create(origin: String, token: String?, service: Class<T>): T {
        val normalized = SessionScope.normalizeOrigin(origin)
        val client = transport.newBuilder().addInterceptor { chain ->
            val builder = chain.request().newBuilder().header("Accept", "application/json")
            if (!token.isNullOrBlank()) builder.header("Authorization", "Bearer $token")
            chain.proceed(builder.build())
        }.build()
        return Retrofit.Builder().baseUrl(normalized).client(client)
            .addConverterFactory(GsonConverterFactory.create()).build().create(service)
    }
    fun createContentService(origin: String, token: String? = null): com.askway.app.content.ContentApi =
        create(origin, token, com.askway.app.content.ContentApi::class.java)
    fun createService(origin: String, token: String? = null): AskWayApi =
        create(origin, token, AskWayApi::class.java)
    fun createService(session: SessionContext): AskWayApi = createService(session.scope.origin, session.token)
    fun createPlanningService(session: SessionContext): PlanningApi =
        create(session.scope.origin, session.token, PlanningApi::class.java)
    fun createWaypointSuggestionService(session: SessionContext): WaypointSuggestionApi =
        create(session.scope.origin, session.token, WaypointSuggestionApi::class.java)
    fun createJourneyService(session: SessionContext): JourneyApi =
        create(session.scope.origin, session.token, JourneyApi::class.java)
    fun createMapService(session: SessionContext): MapApi =
        create(session.scope.origin, session.token, MapApi::class.java)
    fun createVersionRefreshService(session: SessionContext): VersionRefreshApi =
        create(session.scope.origin, session.token, VersionRefreshApi::class.java)
}
