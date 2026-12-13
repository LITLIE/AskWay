package com.askway.app.content

import com.askway.app.data.ApiClient
import com.askway.app.data.SessionContext
import com.askway.app.data.SessionScope
import com.askway.app.data.dto.*
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test
import java.util.UUID

/** Real Retrofit/Gson requests to an explicitly supplied isolated local service. */
class ContentHttpContractTest {
    @Test fun productionAndroidClientReadsAndWritesRealContentWithoutChangingBrowseDraft()=runBlocking {
        val origin=System.getenv("ASKWAY_CONTENT_HTTP_BASE") ?: error("Isolated HTTP origin is required")
        require(origin.startsWith("http://127.0.0.1:"))
        val anonymous=ApiClient.createContentService(origin)
        val articles=anonymous.articles();assertEquals(0,articles.code);assertEquals(3,articles.data!!.total)
        val article=articles.data!!.items.first();assertTrue(article.stops.all{it.attraction.attractionId==it.attractionId})
        val account="android-${UUID.randomUUID().toString().take(8)}"
        val session=ApiClient.createService(origin).register(RegisterRequest(account,"isolated-test-123",account)).data!!
        val content=ApiClient.createContentService(origin,session.token)
        val context=SessionContext(SessionScope.of(origin,session.user.userId),session.token,account,1)
        val planning=ApiClient.createPlanningService(context)
        val before=planning.draft().data!!
        content.article(article.id);assertEquals(before,planning.draft().data!!)
        assertTrue(content.favoriteArticle(article.id,ActiveContent(true)).data!!.favorite)
        assertEquals(1,content.articles(favorites=1).data!!.total)
        val apply=DiscoveryApply(before.condition.preference.prefId,before.condition.preference.updatedAt,article.stops.map{DiscoveryStop(it.attractionId,it.stayMinutes)},"android-apply-1")
        val after=content.applyArticle(article.id,apply);assertEquals(0,after.code)
        assertEquals(article.stops.map{it.attractionId},after.data!!.preference.routeStops!!.map{it.attractionId})
        assertEquals("DRAFT",after.data!!.preference.status)
        assertEquals(after.data,content.applyArticle(article.id,apply).data)
        val created=content.createPost(PostBody("原生客户端隔离检查","只验证真实JSON契约，不发布到业务数据。","QUESTION","路线交流",listOf(article.stops.first().attractionId),emptyList(),"android-post-1"))
        assertEquals(0,created.code);val post=created.data!!;assertTrue(post.isMine);assertEquals("PENDING",post.status)
        assertEquals(post.id,content.posts(mine=1).data!!.items.single().id)
        assertEquals(0,anonymous.posts().data!!.total)
        assertEquals("USER",content.me().data!!.role)
        val edited=content.editPost(post.id,PostBody(post.title,"编辑后仍需审核。","STORY","路线交流",post.attractionIds,emptyList()))
        assertEquals("PENDING",edited.data!!.status)
        assertEquals(true,content.deletePost(post.id).data!!["deleted"])
    }
}
