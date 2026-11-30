package com.askway.app.content

import android.os.Bundle
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.*
import androidx.appcompat.app.AlertDialog
import androidx.core.widget.doAfterTextChanged
import androidx.lifecycle.ViewModelProvider
import com.askway.app.data.dto.AttractionDto
import com.askway.app.MainActivity
import com.askway.app.data.ApiClient
import com.askway.app.ui.typography.AppTypography
import com.askway.app.ui.typography.TextRole

class DiscoverFragment:ContentFragment(){
    private lateinit var memory:ContentDraftSession
    private var previewDialog:AlertDialog?=null
    private var keyword=""
    private var theme=""
    private var favorites=false
    private var pageNo=1
    private var total=0
    private var items=listOf<Article>()
    private var detail:Article?=null
    private lateinit var query:EditText
    override fun onViewCreated(view:View,state:Bundle?){super.onViewCreated(view,state);memory=ViewModelProvider(this)[ContentDraftSession::class.java];renderShell()}
    override fun onSessionChanged(){
        val owner=prefs.session()?.scope?.key ?: "anonymous:"+prefs.baseUrl
        if(memory.bind(owner,prefs.epoch)){previewDialog?.dismiss();previewDialog=null;detail=null;pageNo=1}
        if(memory.preview!=null){status.text="已恢复路线点预览；当前规划草稿尚未改动";showPreview()}else load()
    }
    override fun onSaveInstanceState(outState:Bundle){if(::memory.isInitialized)memory.persist();super.onSaveInstanceState(outState)}
    override fun onDestroyView(){if(::memory.isInitialized)memory.persist();previewDialog=null;super.onDestroyView()}
    fun showFavorites(){cancelWork();favorites=true;detail=null;pageNo=1;if(view!=null){renderShell();load()}}
    private fun renderShell(){page.removeAllViews();add(page,text("下一程，从好奇开始",TextRole.TITLE),0);add(page,text("珠海编辑精选 · 先读懂地方，再规划自己的路线"));query=field("搜索地点、攻略或主题",keyword);add(page,query);add(page,button("搜索精选"){keyword=query.text.toString().trim();pageNo=1;detail=null;load()});add(page,button(if(theme.isBlank())"全部主题" else "主题：$theme"){val themes=arrayOf("全部主题","海湾初见","海岛与建筑","认识这座城");AlertDialog.Builder(requireContext()).setTitle("选择主题").setItems(themes){_,i->theme=if(i==0)"" else themes[i];pageNo=1;detail=null;renderShell();load()}.show().also{AppTypography.bindDialog(it)}});add(page,button(if(favorites)"查看全部精选" else "我的精选收藏"){if(!favorites&&!login())return@button;favorites=!favorites;pageNo=1;detail=null;renderShell();load()});add(page,status);add(page,content);add(page,button("刷新内容"){detail?.let{open(it.id)}?:load()})}
    override fun handleBack():Boolean {if(detail==null)return false;cancelWork();renderList();return true}
    private fun load(){val captured=prefs.epoch;run("正在读取精选…"){val result=data(api().articles(keyword.takeIf{it.isNotBlank()},theme.takeIf{it.isNotBlank()},if(favorites)1 else null,pageNo));if(!current(captured))return@run;items=result.items;total=result.total;status.text=if(items.isEmpty())"暂时没有匹配内容，试试其他关键词或主题。" else "${result.total} 篇精选 · 现场信息请在出发前核实";renderList()}}
    private fun renderList(){detail=null;content.removeAllViews();items.forEach{article->val box=card();add(box,ContentCoverView(requireContext(),article.coverKey).apply{contentDescription="${article.theme}主题插画";minimumHeight=dp(120)},0);add(box,text(article.theme,TextRole.SECONDARY));add(box,text(article.title,TextRole.TITLE));add(box,text(article.summary));add(box,text("${article.stops.size} 个参考地点 · 资料未核验",TextRole.SECONDARY));add(box,button("阅读攻略"){open(article.id)})};if(pageNo>1)add(content,button("上一页"){pageNo--;load()});if(pageNo*20<total)add(content,button("下一页"){pageNo++;load()})}
    private fun open(id:String){val captured=prefs.epoch;run("正在打开攻略…"){val article=data(api().article(id));if(!current(captured))return@run;detail=article;status.text="编辑推荐与现场事实分别标注";renderDetail(article)}}
    private fun renderDetail(article:Article){content.removeAllViews();add(content,button("返回精选列表"){renderList()});val box=card();add(box,ContentCoverView(requireContext(),article.coverKey).apply{minimumHeight=dp(150)},0);add(box,text(article.title,TextRole.TITLE));add(box,text("${article.city} · ${article.theme} · 内容版本 ${article.version}",TextRole.SECONDARY));add(box,text(article.body));add(box,text("开放时间、收费、入口与参考停留均待核验。这里是路线灵感，尚未按你的日期和预算计算。",TextRole.SECONDARY));article.stops.forEachIndexed{i,stop->add(box,text("${i+1}. ${stop.attraction.name} · ${if(stop.stayMinutes==0)"仅经过" else "参考停留 ${stop.stayMinutes} 分钟（可修改）"}"));add(box,button("查看${stop.attraction.name}资料"){val a=stop.attraction;AlertDialog.Builder(requireContext()).setTitle(a.name).setMessage("${a.safetyNote}\n\n开放：${a.openInfo.text.ifBlank{"待核验"}}\n费用：${a.feeInfo.text.ifBlank{"待核验"}}\n位置为目录参考位置，入口和现场安排请再确认。\n\n来源：${a.sourceRefs.joinToString("\n")}").setPositiveButton("知道了",null).show().also{AppTypography.bindDialog(it)}})};article.sourceRefs.forEach{source->add(box,button("资料来源：${source.label}"){val uri=Uri.parse(source.url);if(uri.scheme in listOf("https","http"))try{startActivity(Intent(Intent.ACTION_VIEW,uri))}catch(_:Exception){message("此设备暂时无法打开链接")}})};add(box,text("更新：${article.updatedAt.take(10)}",TextRole.SECONDARY));add(box,button(if(article.favorite)"取消收藏" else "收藏这篇攻略"){if(!login())return@button;val captured=prefs.epoch;run("正在更新收藏…"){val result=data(api().favoriteArticle(article.id,ActiveContent(!article.favorite)));if(current(captured)){detail=article.copy(favorite=result.favorite);renderDetail(detail!!);status.text=if(result.favorite)"已收藏，可在我的页继续阅读" else "已取消收藏"}}});add(box,button("预览并编辑路线点",true){preview(article)})}
    private fun preview(article:Article){
        if(memory.preview==null)memory.preview=DiscoveryPreviewDraft(article.id,article.title,article.stops.map{PreviewStopDraft(it.attractionId,it.attraction.name,it.stayMinutes.toString())}.toMutableList())
        showPreview()
    }
    private fun showPreview(){
        val preview=memory.preview?:return
        if(previewDialog?.isShowing==true)return
        val captured=prefs.epoch
        val layout=column().apply{setPadding(dp(16),0,dp(16),dp(8))}
        val explanation=text("仅预览不会改变草稿。可调整地点、顺序和停留。继续后还需明确确认替换。")
        val rows=column();add(layout,explanation,0);add(layout,rows)
        fun render(){
            rows.removeAllViews()
            preview.stops.forEachIndexed{i,item->
                val row=column();add(row,text("${i+1}. ${item.name}",TextRole.TITLE))
                val stay=field("停留分钟",item.stayInput)
                stay.inputType=android.text.InputType.TYPE_CLASS_NUMBER;stay.filters=arrayOf(android.text.InputFilter.LengthFilter(8));add(row,stay)
                add(row,text("0–1440分钟，0表示仅经过",TextRole.SECONDARY))
                if(item.stayInput.toIntOrNull()?.let{it in 0..1440}!=true)stay.error="请输入0–1440分钟"
                stay.doAfterTextChanged{value->item.stayInput=value.toString();memory.persist();if(item.stayInput.toIntOrNull()?.let{it in 0..1440}!=true)stay.error="请输入0–1440分钟"}
                if(i>0)add(row,button("向前移动"){val v=preview.stops.removeAt(i);preview.stops.add(i-1,v);memory.persist();render()})
                if(i<preview.stops.lastIndex)add(row,button("向后移动"){val v=preview.stops.removeAt(i);preview.stops.add(i+1,v);memory.persist();render()})
                add(row,button("移除地点"){if(preview.stops.size<=2)explanation.text="路线至少保留两个地点" else {preview.stops.removeAt(i);memory.persist();render()}});add(rows,row,16)
            }
        }
        render()
        add(layout,button("增加目录地点"){
            if(preview.stops.size>=7){explanation.text="每条参考路线最多7个地点";return@button}
            run("正在读取地点目录…"){
                val catalog=data(ApiClient.createService(prefs.baseUrl,prefs.session()?.token).attractions()).items.filter{a->preview.stops.none{it.attractionId==a.attractionId}}
                if(current(captured))AlertDialog.Builder(requireContext()).setTitle("选择目录地点").setItems(catalog.map{it.name}.toTypedArray()){_,i->if(current(captured)){val a=catalog[i];preview.stops.add(PreviewStopDraft(a.attractionId,a.name,"0"));memory.persist();render()}}.show().also{AppTypography.bindDialog(it)}
            }
        })
        previewDialog=dialog("路线点预览",layout,"继续核对草稿",onCancel={memory.preview=null;previewDialog=null}){d->
            if(!current(captured)){d.dismiss();return@dialog}
            if(!login()){d.dismiss();previewDialog=null;return@dialog}
            val value=preview.stops.map{DiscoveryStop(it.attractionId,it.stayInput.toIntOrNull()?:-1)}
            if(!ContentRules.validStops(value)){explanation.text="请保留2–7个不同地点并核对停留";return@dialog}
            val article=Article(id=preview.articleId,title=preview.title,stops=preview.stops.map{ArticleStop(it.attractionId,it.stayInput.toInt(),AttractionDto(attractionId=it.attractionId,name=it.name))})
            memory.preview=null;d.dismiss();previewDialog=null;(activity as? MainActivity)?.previewDiscovery(article)
        }
    }
}
