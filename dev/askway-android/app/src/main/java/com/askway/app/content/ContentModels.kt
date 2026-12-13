package com.askway.app.content

import com.askway.app.data.dto.AttractionDto

data class ContentPage<T>(val total:Int=0,val items:List<T> = emptyList(),val page:Int=1,val pageSize:Int=20)
data class SourceReference(val label:String="",val url:String="")
data class ArticleStop(val attractionId:String="",val stayMinutes:Int=0,val attraction:AttractionDto=AttractionDto())
data class Article(val id:String="",val title:String="",val summary:String="",val body:String="",val city:String="",val theme:String="",val tags:List<String> = emptyList(),val coverKey:String="bay",val sourceRefs:List<SourceReference> = emptyList(),val verificationStatus:String="UNVERIFIED",val status:String="",val version:Int=1,val updatedAt:String="",val stops:List<ArticleStop> = emptyList(),val favorite:Boolean=false)
data class DiscoveryStop(val attractionId:String,val stayMinutes:Int)
data class DiscoveryApply(val expectedPrefId:String,val expectedUpdatedAt:String,val stops:List<DiscoveryStop>,val clientRequestId:String?=null)
data class ActiveContent(val active:Boolean)
data class FavoriteResult(val favorite:Boolean=false)
data class LikeResult(val liked:Boolean=false,val likeCount:Int=0)
data class ContentAuthor(val userId:String="",val nickname:String="")
data class ContentMedia(val id:String="",val url:String="",val mimeType:String="",val bytes:Long=0)
data class CommunityPost(val id:String="",val author:ContentAuthor=ContentAuthor(),val isMine:Boolean=false,val title:String="",val body:String="",val type:String="STORY",val topic:String="",val attractionIds:List<String> = emptyList(),val media:List<ContentMedia> = emptyList(),val status:String="PENDING",val moderationNote:String="",val createdAt:String="",val updatedAt:String="",val likeCount:Int=0,val commentCount:Int=0,val liked:Boolean=false,val favorite:Boolean=false)
data class CommunityComment(val id:String="",val postId:String="",val parentId:String?=null,val author:ContentAuthor=ContentAuthor(),val isMine:Boolean=false,val body:String="",val status:String="PENDING",val moderationNote:String="",val createdAt:String="",val updatedAt:String="")
data class PostBody(val title:String,val body:String,val type:String,val topic:String,val attractionIds:List<String>,val mediaIds:List<String>,val clientRequestId:String?=null)
data class CommentBody(val body:String,val parentId:String?=null)
data class ReportBody(val targetType:String,val targetId:String,val reason:String)
data class MediaBody(val filename:String,val mimeType:String,val dataBase64:String)
data class CommunityMe(val role:String="USER",val restricted:Boolean=false,val postCount:Int=0,val favoriteCount:Int=0)

object ContentRules {
    const val MAX_IMAGE_BYTES=4*1024*1024
    const val MAX_IMAGES=6
    val imageTypes=setOf("image/jpeg","image/png","image/webp")
    fun validStops(stops:List<DiscoveryStop>)=stops.size in 2..7 && stops.all {it.attractionId.isNotBlank() && it.stayMinutes in 0..1440} && stops.map{it.attractionId}.distinct().size==stops.size
    fun status(value:String)=when(value){"PUBLISHED"->"已发布";"PENDING"->"待审核";"REJECTED"->"未通过审核";"HIDDEN"->"已下架";else->value}
}
