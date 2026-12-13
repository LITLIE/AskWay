package com.askway.app.content

import com.askway.app.data.dto.ApiResponse
import com.askway.app.data.dto.ConditionViewDto
import okhttp3.ResponseBody
import retrofit2.http.*

interface ContentApi {
    @GET("api/discover") suspend fun articles(@Query("keyword") keyword:String?=null,@Query("theme") theme:String?=null,@Query("favorites") favorites:Int?=null,@Query("page") page:Int=1):ApiResponse<ContentPage<Article>>
    @GET("api/discover/{id}") suspend fun article(@Path("id") id:String):ApiResponse<Article>
    @PUT("api/discover/{id}/favorite") suspend fun favoriteArticle(@Path("id") id:String,@Body body:ActiveContent):ApiResponse<FavoriteResult>
    @POST("api/discover/{id}/apply") suspend fun applyArticle(@Path("id") id:String,@Body body:DiscoveryApply):ApiResponse<ConditionViewDto>
    @GET("api/community/posts") suspend fun posts(@Query("keyword") keyword:String?=null,@Query("topic") topic:String?=null,@Query("type") type:String?=null,@Query("mine") mine:Int?=null,@Query("favorites") favorites:Int?=null,@Query("page") page:Int=1):ApiResponse<ContentPage<CommunityPost>>
    @GET("api/community/posts/{id}") suspend fun post(@Path("id") id:String):ApiResponse<CommunityPost>
    @POST("api/community/posts") suspend fun createPost(@Body body:PostBody):ApiResponse<CommunityPost>
    @PATCH("api/community/posts/{id}") suspend fun editPost(@Path("id") id:String,@Body body:PostBody):ApiResponse<CommunityPost>
    @DELETE("api/community/posts/{id}") suspend fun deletePost(@Path("id") id:String):ApiResponse<Map<String,Boolean>>
    @PUT("api/community/posts/{id}/like") suspend fun likePost(@Path("id") id:String,@Body body:ActiveContent):ApiResponse<LikeResult>
    @PUT("api/community/posts/{id}/favorite") suspend fun favoritePost(@Path("id") id:String,@Body body:ActiveContent):ApiResponse<FavoriteResult>
    @GET("api/community/posts/{id}/comments") suspend fun comments(@Path("id") id:String,@Query("page") page:Int=1):ApiResponse<ContentPage<CommunityComment>>
    @POST("api/community/posts/{id}/comments") suspend fun comment(@Path("id") id:String,@Body body:CommentBody):ApiResponse<CommunityComment>
    @PATCH("api/community/comments/{id}") suspend fun editComment(@Path("id") id:String,@Body body:CommentBody):ApiResponse<CommunityComment>
    @DELETE("api/community/comments/{id}") suspend fun deleteComment(@Path("id") id:String):ApiResponse<Map<String,Boolean>>
    @POST("api/community/reports") suspend fun report(@Body body:ReportBody):ApiResponse<Map<String,String>>
    @POST("api/community/media") suspend fun upload(@Body body:MediaBody):ApiResponse<ContentMedia>
    @GET("api/community/media/{id}") suspend fun image(@Path("id") id:String):ResponseBody
    @DELETE("api/community/media/{id}") suspend fun deleteMedia(@Path("id") id:String):ApiResponse<Map<String,Boolean>>
    @GET("api/community/me") suspend fun me():ApiResponse<CommunityMe>
}
