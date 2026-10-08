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

    fun createService(origin: String, token: String? = null): AskWayApi {
        val normalized = SessionScope.normalizeOrigin(origin)
        val client = transport.newBuilder().addInterceptor { chain ->
            val builder = chain.request().newBuilder().header("Accept", "application/json")
            if (!token.isNullOrBlank()) builder.header("Authorization", "Bearer $token")
            chain.proceed(builder.build())
        }.build()
        return Retrofit.Builder().baseUrl(normalized).client(client)
            .addConverterFactory(GsonConverterFactory.create()).build().create(AskWayApi::class.java)
    }
    fun createService(session: SessionContext): AskWayApi = createService(session.scope.origin, session.token)
}
