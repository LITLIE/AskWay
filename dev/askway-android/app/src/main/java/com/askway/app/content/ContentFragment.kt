package com.askway.app.content

import android.os.Bundle
import android.graphics.Typeface
import android.view.*
import android.widget.*
import androidx.appcompat.app.AlertDialog
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import com.askway.app.MainActivity
import com.askway.app.R
import com.askway.app.data.*
import com.askway.app.data.dto.ApiResponse
import com.askway.app.ui.typography.AppTypography
import com.askway.app.ui.typography.TextRole
import com.google.android.material.button.MaterialButton
import com.google.android.material.card.MaterialCardView
import kotlinx.coroutines.*
import retrofit2.HttpException

/** Shared native content layout; every response is fenced to the original server/account epoch. */
abstract class ContentFragment:Fragment() {
    protected lateinit var prefs:AppPrefs
    protected lateinit var page:LinearLayout
    protected lateinit var status:TextView
    protected lateinit var content:LinearLayout
    protected var busy=false
    private var task:Job?=null
    private var epoch:Long=-1
    private var taskGeneration=0L
    private val dialogs=mutableListOf<Pair<AlertDialog,TextView>>()
    protected fun dp(v:Int)=(v*resources.displayMetrics.density).toInt()
    protected fun text(value:String,role:TextRole=TextRole.BODY)=TextView(requireContext()).apply {text=value;AppTypography.apply(this,role);setTextColor(requireContext().getColor(R.color.ink_primary));setLineSpacing(dp(3).toFloat(),1f);if(role==TextRole.TITLE)setTypeface(typeface,Typeface.BOLD)}
    protected fun column()=LinearLayout(requireContext()).apply {orientation=LinearLayout.VERTICAL}
    protected fun add(parent:LinearLayout,child:View,gap:Int=8){
        val element=if(child is EditText) com.google.android.material.textfield.TextInputLayout(requireContext()).apply{hint=child.hint;child.hint=null;addView(child,LinearLayout.LayoutParams(-1,-2))} else child
        parent.addView(element,LinearLayout.LayoutParams(-1,-2).apply {topMargin=dp(gap)})
    }
    protected fun button(label:String,primary:Boolean=false,action:()->Unit)=MaterialButton(requireContext(),null,if(primary) com.google.android.material.R.attr.materialButtonStyle else com.google.android.material.R.attr.materialButtonOutlinedStyle).apply {text=label;minHeight=dp(48);AppTypography.apply(this,TextRole.BODY);if(!primary)com.askway.app.ui.ActionButtonColors.outlined(this);setOnClickListener {if(!busy)action()}}
    protected fun field(label:String,value:String="",multiline:Boolean=false)=EditText(requireContext()).apply {hint=label;contentDescription=label;setText(value);minHeight=dp(56);setTextColor(requireContext().getColor(R.color.ink_primary));inputType=if(multiline) android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE else android.text.InputType.TYPE_CLASS_TEXT;isSingleLine=!multiline;isSaveEnabled=false;AppTypography.apply(this,TextRole.BODY)}
    protected fun card():LinearLayout {val box=column().apply{setPadding(dp(16),dp(16),dp(16),dp(16))};val card=MaterialCardView(requireContext()).apply{radius=dp(20).toFloat();cardElevation=0f;strokeWidth=dp(1);strokeColor=requireContext().getColor(R.color.outline_soft);setCardBackgroundColor(requireContext().getColor(R.color.surface));addView(box)};add(content,card,16);return box}
    override fun onCreateView(inflater:LayoutInflater,container:ViewGroup?,state:Bundle?):View {epoch=-1;prefs=AppPrefs.get(requireContext());page=column().apply {setPadding(dp(20),dp(16),dp(20),dp(32));setBackgroundColor(requireContext().getColor(R.color.askway_bg))};status=text("");content=column();return androidx.core.widget.NestedScrollView(requireContext()).apply{isFillViewport=true;addView(page)}}
    override fun onViewCreated(view:View,state:Bundle?){AppTypography.bind(view,viewLifecycleOwner)}
    override fun onResume(){super.onResume();if(epoch!=prefs.epoch){cancelWork();content.removeAllViews();epoch=prefs.epoch;onSessionChanged()}}
    open fun handleBack():Boolean=false
    protected open fun onOperationFailure() {}
    protected abstract fun onSessionChanged()
    protected fun api():ContentApi {val s=prefs.session();return ApiClient.createContentService(prefs.baseUrl,s?.token)}
    protected fun login():Boolean {if(prefs.isLoggedIn)return true;(activity as? MainActivity)?.showAccount();return false}
    protected fun message(value:String){status.text=value;view?.let{AppTypography.message(it,value)}}
    protected suspend fun <T> data(response:ApiResponse<T>):T {if(response.code!=0||response.data==null)throw IllegalStateException(response.message.ifBlank{"服务未返回有效内容"});return response.data}
    private fun setControls(view:View,enabled:Boolean){if(view is Button||view is EditText)view.isEnabled=enabled;if(view is ViewGroup)for(i in 0 until view.childCount)setControls(view.getChildAt(i),enabled)}
    private fun dialogProgress(label:String?,running:Boolean){dialogs.filter{it.first.isShowing}.forEach{(d,error)->d.window?.decorView?.let{setControls(it,!running)};if(label!=null)error.text=label;d.setCancelable(!running);d.getButton(AlertDialog.BUTTON_POSITIVE)?.isEnabled=!running;d.getButton(AlertDialog.BUTTON_NEGATIVE)?.isEnabled=!running}}
    protected fun run(label:String,action:suspend ()->Unit){
        if(busy)return
        val captured=prefs.epoch;val origin=prefs.baseUrl;val generation=++taskGeneration
        busy=true;status.text=label;setControls(page,false);dialogProgress(label,true)
        task=viewLifecycleOwner.lifecycleScope.launch{
            try{if(current(captured)&&prefs.baseUrl==origin)action()}catch(c:CancellationException){throw c}catch(e:Exception){
                if(view!=null&&prefs.epoch==captured&&prefs.baseUrl==origin&&taskGeneration==generation){
                    val error=when(e){is HttpException->when(e.code()){401->"登录已过期，请到我的页更新登录";403->"此账号暂不能进行该操作，请联系维护者";404->"内容已不存在或尚未公开";409->"内容已经变化，请刷新后重试";else->"操作未完成，请重试（${e.code()}）"};else->e.message?.takeIf{e is IllegalStateException||e is IllegalArgumentException}?:"连接未完成，请检查局域网服务后重试。已填写的内容继续保留。"}
                    status.text=error;dialogProgress(error,false);onOperationFailure()
                }
            }finally{if(taskGeneration==generation){busy=false;setControls(page,true);dialogProgress(null,false)}}
        }
    }
    protected fun cancelWork(){taskGeneration++;task?.cancel();busy=false;setControls(page,true);dialogProgress(null,false)}
    protected fun current(captured:Long)=view!=null&&prefs.epoch==captured
    protected fun dialog(title:String,body:View,positive:String,onCancel:(()->Unit)?=null,action:(AlertDialog)->Unit):AlertDialog {
        val error=text("",TextRole.SECONDARY).apply{accessibilityLiveRegion=View.ACCESSIBILITY_LIVE_REGION_POLITE}
        val wrapper=column().apply{setPadding(dp(16),0,dp(16),dp(12))};add(wrapper,body,0);add(wrapper,error)
        val d=AlertDialog.Builder(requireContext()).setTitle(title).setView(ScrollView(requireContext()).apply{addView(wrapper)}).setNegativeButton("取消"){_,_->onCancel?.invoke()}.setPositiveButton(positive,null).create()
        d.setOnCancelListener{onCancel?.invoke()};dialogs.add(d to error);d.setOnDismissListener{dialogs.removeAll{it.first===d}}
        d.setOnShowListener{d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener{if(!busy)action(d)}};AppTypography.show(d);return d
    }
    protected fun confirm(title:String,body:String,action:()->Unit){AlertDialog.Builder(requireContext()).setTitle(title).setMessage(body).setNegativeButton("取消",null).setPositiveButton("确认"){_,_->action()}.show().also{AppTypography.bindDialog(it)}}
    override fun onDestroyView(){cancelWork();dialogs.toList().forEach{it.first.dismiss()};dialogs.clear();super.onDestroyView()}
}
