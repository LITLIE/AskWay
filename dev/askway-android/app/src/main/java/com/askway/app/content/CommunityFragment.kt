package com.askway.app.content

import android.os.Bundle
import android.net.Uri
import android.graphics.BitmapFactory
import android.util.Base64
import android.view.View
import android.widget.*
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.core.widget.doAfterTextChanged
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.lifecycleScope
import com.askway.app.data.ApiClient
import com.askway.app.data.dto.AttractionDto
import com.askway.app.ui.typography.AppTypography
import com.askway.app.ui.typography.TextRole
import kotlinx.coroutines.*
import java.util.UUID

class CommunityFragment:ContentFragment(){
    private lateinit var memory:ContentDraftSession
    private var interactionDialog:AlertDialog?=null
    private var publishPreviewDialog:AlertDialog?=null
    override fun onOperationFailure(){val edit=memory.editor;if(edit!=null&&PostSubmission.requiresReview(edit)){publishPreviewDialog?.dismiss();publishPreviewDialog=null;renderPendingSubmission(edit)}}
    private var keyword="";private var topic="";private var type:String?=null;private var mine=false;private var favorites=false;private var pageNo=1
    private var selected:CommunityPost?=null
    private var catalog=listOf<AttractionDto>()
    private val images=registerForActivityResult(ActivityResultContracts.GetMultipleContents()){uris->val edit=memory.editor?:return@registerForActivityResult;val remaining=ContentRules.MAX_IMAGES-edit.media.size-edit.local.size;if(uris.size>remaining)message("每篇最多6张图片，已保留前${remaining.coerceAtLeast(0)}张");edit.local.addAll(uris.take(remaining.coerceAtLeast(0)).map{it.toString()});memory.persist();renderEditor()}
    override fun onViewCreated(view:View,state:Bundle?){super.onViewCreated(view,state);memory=ViewModelProvider(this)[ContentDraftSession::class.java];shell()}
    override fun onSessionChanged(){
        val owner=prefs.session()?.scope?.key ?: "anonymous:"+prefs.baseUrl
        if(memory.bind(owner,prefs.epoch)){selected=null;interactionDialog?.dismiss();interactionDialog=null}
        if(memory.editor!=null)renderEditor()else if(memory.interaction!=null){content.removeAllViews();status.text="已恢复尚未提交的内容，请核对后继续";showInteraction()}else load()
    }
    override fun onSaveInstanceState(outState:Bundle){if(::memory.isInitialized)memory.persist();super.onSaveInstanceState(outState)}
    override fun onDestroyView(){if(::memory.isInitialized)memory.persist();interactionDialog=null;super.onDestroyView()}
    fun showMine(){cancelWork();mine=true;favorites=false;selected=null;pageNo=1;if(view!=null){shell();load()}}
    fun showFavorites(){cancelWork();favorites=true;mine=false;selected=null;pageNo=1;if(view!=null){shell();load()}}
    private fun shell(){page.removeAllViews();add(page,text("把路上的发现，留给同行的人",TextRole.TITLE),0);add(page,text("真实游记与出行问答 · 发帖和互动需要连接服务"));val search=field("关键词",keyword);add(page,search);add(page,button("搜索社区"){keyword=search.text.toString().trim();pageNo=1;load()});add(page,button("筛选：${when{mine->"我的发布";favorites->"我的收藏";type=="STORY"->"游记";type=="QUESTION"->"问答";else->"全部内容"}}${topic.takeIf{it.isNotBlank()}?.let{" · $it"}.orEmpty()}"){val choices=arrayOf("全部内容","图文游记","出行问答","我的发布","我的收藏","按主题筛选");AlertDialog.Builder(requireContext()).setTitle("浏览社区").setItems(choices){_,i->if(i in 3..4&&!login())return@setItems;if(i==5){val input=field("主题关键词",topic);dialog("主题筛选",input,"应用"){d->topic=input.text.toString().trim();pageNo=1;d.dismiss();shell();load()};return@setItems};mine=i==3;favorites=i==4;type=when(i){1->"STORY";2->"QUESTION";else->null};topic="";pageNo=1;shell();load()}.show().also{AppTypography.bindDialog(it)}});add(page,button("写游记 / 提问",true){if(login())startEditor()});add(page,status);add(page,content);add(page,button("刷新"){if(memory.editor!=null)message("发布编辑保留中，请先完成或取消")else selected?.let{open(it.id)}?:load()})}
    override fun handleBack():Boolean {if(selected==null)return false;cancelWork();selected=null;load();return true}
    private fun load(){if(memory.editor!=null){renderEditor();return};val captured=prefs.epoch;run("正在读取社区…"){val result=data(api().posts(keyword.takeIf{it.isNotBlank()},topic.takeIf{it.isNotBlank()},type,if(mine)1 else null,if(favorites)1 else null,pageNo));if(!current(captured))return@run;selected=null;content.removeAllViews();status.text=if(result.items.isEmpty())"这里还没有匹配的内容。分享一段真实体验，或提出具体的出行问题。" else "${result.total} 篇内容 · 第 $pageNo 页";result.items.forEach{post->val box=card();add(box,text(if(post.type=="QUESTION")"出行问答 · ${post.topic}" else "旅行游记 · ${post.topic}",TextRole.SECONDARY),0);add(box,text(post.title,TextRole.TITLE));add(box,text(post.body.take(130)+(if(post.body.length>130)"…" else "")));add(box,text("${post.author.nickname} · ${post.likeCount} 赞 · ${post.commentCount} 条评论${if(post.isMine)" · ${ContentRules.status(post.status)}" else ""}",TextRole.SECONDARY));add(box,button("查看内容"){open(post.id)})};if(pageNo>1)add(content,button("上一页"){pageNo--;load()});if(pageNo*20<result.total)add(content,button("下一页"){pageNo++;load()})}}
    private fun open(id:String){val captured=prefs.epoch;run("正在打开内容…"){val service=api();val post=data(service.post(id));val comments=data(service.comments(id));if(!current(captured))return@run;selected=post;renderPost(post,comments.items,comments.total);status.text=if(post.isMine)"${ContentRules.status(post.status)} ${post.moderationNote}" else "社区经验仅供参考，请核实现场信息"}}
    private fun renderPost(post:CommunityPost,comments:List<CommunityComment>,total:Int){content.removeAllViews();add(content,button("返回社区列表"){selected=null;load()});val box=card();add(box,text(post.title,TextRole.TITLE),0);add(box,text("${post.author.nickname} · ${post.createdAt.take(10)} · ${post.topic}",TextRole.SECONDARY));add(box,text(post.body));post.media.forEach{media->val image=ImageView(requireContext()).apply{adjustViewBounds=true;minimumHeight=dp(80);maxHeight=dp(360);contentDescription="${post.title}的旅行照片";scaleType=ImageView.ScaleType.FIT_CENTER};add(box,image);loadImage(media,image)};if(post.attractionIds.isNotEmpty())add(box,button("查看关联景点"){val captured=prefs.epoch;run("正在读取景点…"){val list=data(ApiClient.createService(prefs.baseUrl,prefs.session()?.token).attractions()).items.filter{it.attractionId in post.attractionIds};if(current(captured))AlertDialog.Builder(requireContext()).setTitle("关联景点").setMessage(list.joinToString("\n"){"${it.name} · 未核验"}).setPositiveButton("关闭",null).show().also{AppTypography.bindDialog(it)}}});add(box,button(if(post.liked)"取消点赞 · ${post.likeCount}" else "点赞 · ${post.likeCount}"){if(login())mutate("正在更新点赞…",{data(api().likePost(post.id,ActiveContent(!post.liked)))}){open(post.id)}});add(box,button(if(post.favorite)"取消收藏" else "收藏内容"){if(login())mutate("正在更新收藏…",{data(api().favoritePost(post.id,ActiveContent(!post.favorite)))}){open(post.id)}});if(post.isMine){add(box,button("编辑内容"){startEditor(post)});add(box,button("删除内容"){confirm("删除这篇内容","内容删除后将不再展示。已保存旅行不受影响。") {mutate("正在删除…",{data(api().deletePost(post.id))}){selected=null;load()}}})}else add(box,button("举报内容"){report("POST",post.id)});add(box,button("写评论"){comment(post.id)});add(box,text("评论与回复 · $total",TextRole.TITLE));if(comments.isEmpty())add(box,text("还没有公开评论。说说你的经验或疑问。"));comments.forEach{c->val row=column();add(row,text("${c.author.nickname}${if(c.parentId!=null)" · 回复" else ""}${if(c.isMine)" · ${ContentRules.status(c.status)}" else ""}",TextRole.SECONDARY));add(row,text(c.body));add(row,button("回复 ${c.author.nickname}"){comment(post.id,parentId=c.id)});if(c.isMine){add(row,button("编辑评论"){comment(post.id,existing=c)});add(row,button("删除评论"){confirm("删除评论","确认删除这条评论？"){mutate("正在删除…",{data(api().deleteComment(c.id))}){open(post.id)}}})}else add(row,button("举报评论"){report("COMMENT",c.id)});add(box,row,16)};if(comments.size<total)add(box,button("加载更多评论"){val captured=prefs.epoch;run("正在读取评论…"){val next=data(api().comments(post.id,comments.size/20+1));if(current(captured))renderPost(post,comments+next.items,next.total)}})}
    private fun loadImage(media:ContentMedia,image:ImageView){val captured=prefs.epoch;val service=api();viewLifecycleOwner.lifecycleScope.launch{try{val bitmap=withContext(Dispatchers.IO){service.image(media.id).use{body->require(body.contentLength()<=ContentRules.MAX_IMAGE_BYTES);val bytes=body.byteStream().use{it.readBytesBounded(ContentRules.MAX_IMAGE_BYTES)};val bounds=BitmapFactory.Options().apply{inJustDecodeBounds=true};BitmapFactory.decodeByteArray(bytes,0,bytes.size,bounds);val options=BitmapFactory.Options().apply{inSampleSize=maxOf(1,maxOf(bounds.outWidth,bounds.outHeight)/1200)};BitmapFactory.decodeByteArray(bytes,0,bytes.size,options)}};if(current(captured))image.setImageBitmap(bitmap)}catch(c:CancellationException){throw c}catch(_:Exception){if(current(captured)){image.contentDescription="图片读取失败，点击重试";image.setImageResource(android.R.drawable.ic_menu_report_image);image.setOnClickListener{loadImage(media,image)};status.text="部分图片未能读取，可点击图片重试"}}}}
    private fun mutate(label:String,action:suspend()->Unit,after:()->Unit){val captured=prefs.epoch;run(label){action();if(current(captured)){busy=false;after()}}}
    private fun comment(postId:String,parentId:String?=null,existing:CommunityComment?=null){
        if(!login())return
        memory.interaction?.let{showInteraction();return}
        memory.interaction=InteractionDraft("COMMENT",postId,parentId,existing?.id,body=existing?.body.orEmpty());showInteraction()
    }
    private fun report(type:String,id:String){if(!login())return;memory.interaction?.let{showInteraction();return};memory.interaction=InteractionDraft("REPORT",targetType=type,targetId=id);showInteraction()}
    private fun showInteraction(){
        val draft=memory.interaction?:return
        if(interactionDialog?.isShowing==true)return
        val captured=prefs.epoch
        val isComment=draft.kind=="COMMENT"
        val input=field(if(isComment)"评论内容（1–2000字）" else  "说明举报原因（3–1000字）",draft.body,true)
        input.filters=arrayOf(android.text.InputFilter.LengthFilter(if(isComment)2000 else 1000))
        input.doAfterTextChanged{draft.body=it.toString();memory.persist()}
        val body=column();add(body,input,0)
        if(draft.submissionStarted){
            add(body,text("上一次提交结果尚未确认。内容已保留，不会自动重发；请先查看原帖或本人记录，避免重复提交。",TextRole.SECONDARY))
            add(body,button("保留文字并返回查看"){interactionDialog?.dismiss();interactionDialog=null;if(draft.postId.isNotBlank())open(draft.postId)else load()})
        }
        val title=if(!isComment)"举报内容" else  if(draft.commentId!=null)"编辑评论" else  if(draft.parentId!=null)"回复评论" else  "写评论"
        interactionDialog=dialog(title,body,if(draft.submissionStarted)"已核对，继续提交" else  "提交审核",onCancel={memory.interaction=null;interactionDialog=null}){d->
            if(!current(captured)){d.dismiss();return@dialog}
            val value=input.text.toString().trim();val range=if(isComment)1..2000 else 3..1000
            if(value.length !in range){input.error=if(isComment)"请输入1–2000字" else  "请输入3–1000字";return@dialog}
            draft.submissionStarted=true;memory.persist()
            mutate("正在提交，请勿重复操作…",{
                if(isComment){if(draft.commentId==null)data(api().comment(draft.postId,CommentBody(value,draft.parentId)))else data(api().editComment(draft.commentId,CommentBody(value)))}
                else data(api().report(ReportBody(draft.targetType,draft.targetId,value)))
            }){memory.interaction=null;d.dismiss();interactionDialog=null;if(isComment)open(draft.postId)else message("举报已提交，由管理员处理")}
        }
    }
    fun startSharedPost(places:List<Pair<String,String>>) {
        cancelWork()
        if(memory.editor!=null){renderEditor();message("已有未提交内容，已保留；请先完成或取消，再分享行程片段");return}
        memory.editor=PostEditor(title="一次旅行的片段",body=places.joinToString(" → "){it.second},topic="旅行记录",attractionIds=places.map{it.first}.distinct().toMutableList())
        renderEditor()
    }
    private fun startEditor(post:CommunityPost?=null){if(memory.editor!=null){renderEditor();return};memory.editor=if(post==null)PostEditor()else PostEditor(post.id,post.title,post.body,post.type,post.topic,post.attractionIds.toMutableList(),post.media.toMutableList());renderEditor()}
    private fun renderEditor(){val edit=memory.editor?:return;memory.persist();if(PostSubmission.requiresReview(edit)){renderPendingSubmission(edit);return};content.removeAllViews();selected=null;status.text=if(edit.submissionStarted)"上次提交结果待核对；草稿已恢复，不会自动重发。可在我的发布查看后再决定。" else  "草稿只在本机编辑，提交前可预览；新发和修改均需审核。";val box=card();add(box,text(if(edit.id==null)"记录路上的发现" else "编辑我的内容",TextRole.TITLE),0);val title=field("标题（1–120字）",edit.title);title.filters=arrayOf(android.text.InputFilter.LengthFilter(120));title.doAfterTextChanged{edit.title=it.toString();memory.persist()};add(box,title);val body=field("正文（1–8000字）",edit.body,true);body.minLines=5;body.filters=arrayOf(android.text.InputFilter.LengthFilter(8000));body.doAfterTextChanged{edit.body=it.toString();memory.persist()};add(box,body);val topicInput=field("主题，例如：海边散步",edit.topic);topicInput.filters=arrayOf(android.text.InputFilter.LengthFilter(40));topicInput.doAfterTextChanged{edit.topic=it.toString();memory.persist()};add(box,topicInput);add(box,button(if(edit.type=="STORY")"类型：图文游记（点击切换）" else "类型：出行问答（点击切换）"){edit.type=if(edit.type=="STORY")"QUESTION" else "STORY";renderEditor()});add(box,button("关联景点 · 已选 ${edit.attractionIds.size}"){val captured=prefs.epoch;run("正在读取景点目录…"){catalog=data(ApiClient.createService(prefs.baseUrl,prefs.session()?.token).attractions()).items;if(!current(captured))return@run;val chosen=catalog.map{it.attractionId in edit.attractionIds}.toBooleanArray();AlertDialog.Builder(requireContext()).setTitle("主动选择公开的景点").setMultiChoiceItems(catalog.map{it.name}.toTypedArray(),chosen){_,i,v->chosen[i]=v}.setNegativeButton("取消",null).setPositiveButton("确定"){_,_->if(chosen.count{it}>7){message("关联景点最多7个，请重新选择")}else{edit.attractionIds.clear();edit.attractionIds.addAll(catalog.filterIndexed{i,_->chosen[i]}.map{it.attractionId});renderEditor()}}.show().also{AppTypography.bindDialog(it)}}});add(box,text("图片最多6张，每张≤4MB，仅JPG、PNG、WebP。请使用你有权分享的照片。",TextRole.SECONDARY));add(box,button("选择旅行照片 · ${edit.media.size+edit.local.size}/6"){if(edit.media.size+edit.local.size>=6)message("每篇最多6张图片")else images.launch("image/*")});edit.media.toList().forEach{m->add(box,button("移除已上传图片 ${edit.media.indexOf(m)+1}"){edit.media.remove(m);renderEditor()})};edit.local.toList().forEachIndexed{i,uri->val image=ImageView(requireContext()).apply{adjustViewBounds=true;maxHeight=dp(200);contentDescription="已选照片${i+1}"};add(box,image);viewLifecycleOwner.lifecycleScope.launch{try{val bitmap=withContext(Dispatchers.IO){val bytes=requireContext().contentResolver.openInputStream(Uri.parse(uri))?.use{it.readBytesBounded(ContentRules.MAX_IMAGE_BYTES)}?:throw IllegalArgumentException("无法读取照片");val bounds=BitmapFactory.Options().apply{inJustDecodeBounds=true};BitmapFactory.decodeByteArray(bytes,0,bytes.size,bounds);BitmapFactory.decodeByteArray(bytes,0,bytes.size,BitmapFactory.Options().apply{inSampleSize=maxOf(1,maxOf(bounds.outWidth,bounds.outHeight)/800)})};image.setImageBitmap(bitmap)}catch(c:CancellationException){throw c}catch(_:Exception){image.contentDescription="照片权限已失效，请移除并重新选择";status.text="草稿文字与图片选择已恢复；若图片权限失效，请移除后重新选择照片"}};add(box,button("移除照片${i+1}"){edit.local.remove(uri);renderEditor()})};add(box,button("预览公开内容",true){if(PostSubmission.requiresReview(edit)){renderPendingSubmission(edit);return@button};val errors=when{edit.title.trim().length !in 1..120->"标题需1–120字";edit.body.trim().length !in 1..8000->"正文需1–8000字";edit.topic.trim().length !in 1..40->"主题需1–40字";else->null};if(errors!=null){message(errors);return@button};val preview=column().apply{setPadding(dp(16),0,dp(16),dp(16))};add(preview,text(edit.title,TextRole.TITLE));add(preview,text(edit.body));add(preview,text("公开景点：${edit.attractionIds.map{id->catalog.firstOrNull{it.attractionId==id}?.name?:id}.joinToString("、").ifBlank{"无"}}\n照片：${edit.media.size+edit.local.size}张\n\n仅公开以上主动填写的内容。不会附带私人起终点、日期、预算、同行信息、轨迹或行程访问凭证。\n提交后先进入审核队列。",TextRole.SECONDARY));publishPreviewDialog=dialog("发布前预览",preview,"确认提交审核"){d->publish(edit){d.dismiss();publishPreviewDialog=null}}});add(box,button("取消编辑"){confirm("放弃编辑","本次尚未提交的文字和选择将被清除。"){memory.editor=null;content.removeAllViews();load()}})}
    private fun renderPendingSubmission(edit:PostEditor){
        content.removeAllViews();selected=null;status.text="上次提交结果待确认；内容已保留，未自动重发。"
        val box=card();add(box,text("核对上一次提交",TextRole.TITLE));add(box,text(edit.submittedPayload?.title?:edit.title));add(box,text(edit.submittedPayload?.body?:edit.body))
        add(box,text("先查看我的发布记录。重试会复用同一份提交内容与操作编号，避免新帖重复创建；确认完成后再编辑。",TextRole.SECONDARY))
        add(box,button("查看我的发布记录"){
            val captured=prefs.epoch;run("正在核对发布记录…"){
                val posts=data(api().posts(mine=1)).items
                if(current(captured))AlertDialog.Builder(requireContext()).setTitle("我的发布记录").setMessage(posts.joinToString("\n\n"){"${it.title} · ${ContentRules.status(it.status)}\n${it.body.take(120)}"}.ifBlank{"当前没有发布记录。"}).setPositiveButton("返回核对",null).show().also{AppTypography.bindDialog(it)}
            }
        })
        add(box,button("重试上次提交（内容不变）",true){publish(edit){}})
        add(box,button("结束核对并清除本机草稿"){
            confirm("已核对服务端结果","请确认已查看发布记录。本操作只清除本机暂存文字，不会删除服务端帖子。") {memory.editor=null;load()}
        })
    }
    private fun publish(edit:PostEditor,complete:()->Unit){
        val captured=prefs.epoch;val service=api();val resolver=requireContext().contentResolver
        run("正在上传并提交，请勿重复操作…"){
            while(edit.local.isNotEmpty()&&edit.submittedPayload==null){
                val uri=edit.local.first()
                val body=withContext(Dispatchers.IO){
                    val mime=resolver.getType(Uri.parse(uri))?:"";require(mime in ContentRules.imageTypes){"图片仅支持JPG、PNG、WebP"}
                    val bytes=resolver.openInputStream(Uri.parse(uri))?.use{it.readBytesBounded(ContentRules.MAX_IMAGE_BYTES)}?:throw IllegalArgumentException("照片不可读，请重新选择")
                    MediaBody("travel.${when(mime){"image/png"->"png";"image/webp"->"webp";else->"jpg"}}",mime,Base64.encodeToString(bytes,Base64.NO_WRAP))
                }
                val uploaded=data(service.upload(body));if(!current(captured))return@run
                edit.media.add(uploaded);edit.local.removeAt(0);memory.persist()
            }
            val payload=PostSubmission.payload(edit)
            edit.submittedPayload=payload;edit.submissionStarted=true;memory.persist()
            val post=data(if(edit.id==null)service.createPost(payload)else service.editPost(edit.id!!,payload))
            if(current(captured)){memory.editor=null;complete();busy=false;mine=true;favorites=false;shell();open(post.id)}
        }
    }

}
private fun java.io.InputStream.readBytesBounded(limit:Int):ByteArray{val output=java.io.ByteArrayOutputStream();val chunk=ByteArray(8192);while(true){val n=read(chunk);if(n<0)break;require(output.size()+n<=limit){"每张图片不得超过4MB，请压缩后重试"};output.write(chunk,0,n)};return output.toByteArray()}
