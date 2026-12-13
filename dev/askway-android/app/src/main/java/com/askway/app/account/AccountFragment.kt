package com.askway.app.account

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import com.askway.app.MainActivity
import com.askway.app.data.*
import com.askway.app.data.local.TripCacheRepository
import com.askway.app.databinding.DialogEditTextBinding
import com.askway.app.databinding.FragmentAccountBinding
import com.askway.app.trip.TripRepository
import com.askway.app.R
import com.askway.app.ui.typography.AppTypography
import com.askway.app.ui.typography.TextScale
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/** Account changes preserve owned Room history and invalidate every pending request. */
class AccountFragment : Fragment() {
    private var _binding: FragmentAccountBinding? = null
    private val binding get() = _binding!!
    private lateinit var prefs: AppPrefs
    private val requests = RequestGeneration()
    private var authJob: Job? = null
    private var cacheJob: Job? = null
    private var serverJob: Job? = null

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, state: Bundle?): View {
        _binding = FragmentAccountBinding.inflate(inflater, container, false)
        return binding.root
    }
    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        prefs = AppPrefs.get(requireContext())
        AppTypography.bind(view, viewLifecycleOwner)
        fun selectedScale(id: Int): TextScale = when (id) {
            R.id.text_scale_small -> TextScale.SMALL
            R.id.text_scale_large -> TextScale.LARGE
            else -> TextScale.STANDARD
        }
        binding.textScaleChoices.check(when (prefs.textScale) {
            TextScale.SMALL -> R.id.text_scale_small
            TextScale.STANDARD -> R.id.text_scale_standard
            TextScale.LARGE -> R.id.text_scale_large
        })
        binding.textScaleChoices.setOnCheckedChangeListener { _, id ->
            if (id != View.NO_ID) prefs.textScale = selectedScale(id)
        }
        viewLifecycleOwner.lifecycleScope.launch {
            prefs.textScaleChanges.collect { scale ->
                binding.textScaleChoices.check(when (scale) {
                    TextScale.SMALL -> R.id.text_scale_small
                    TextScale.STANDARD -> R.id.text_scale_standard
                    TextScale.LARGE -> R.id.text_scale_large
                })
            }
        }
        binding.switchAlongRouteReminders.isChecked=prefs.alongRouteRemindersEnabled
        binding.switchAlongRouteReminders.setOnCheckedChangeListener { _, enabled -> prefs.alongRouteRemindersEnabled=enabled }
        binding.etAccount.setText(prefs.account.orEmpty())
        binding.btnLogin.setOnClickListener { authenticate(false) }
        binding.btnRegister.setOnClickListener { authenticate(true) }
        binding.btnLogout.setOnClickListener {
            authJob?.cancel(); cacheJob?.cancel(); requests.advance()
            prefs.clearSession()
            binding.etPassword.text?.clear()
            render("已退出。本机旅行和进度会在对应账号登录后恢复。")
        }
        binding.btnServer.setOnClickListener { showServerDialog() }
        binding.btnSavedJourneys.setOnClickListener { (activity as? MainActivity)?.showTripList() }
        binding.btnFeedback.setOnClickListener {
            AlertDialog.Builder(requireContext()).setTitle("帮助与反馈")
                .setMessage("规划：在问途页描述出行需求，核对条件后生成路线。\n行程：已保存旅行可查看修订和继续游览。\n离线：已经打开并保存到本机的活动、讲解文字和各修订进度可继续使用；在线地图和交通参考需要网络。\n\n遇到问题时，请记录页面提示、操作时间和行程名称，交给项目维护人员。")
                .setPositiveButton("知道了", null).show().also { AppTypography.bindDialog(it) }
        }
        val settings = binding.btnServer.parent as android.widget.LinearLayout
        fun addAction(label:String, action:()->Unit) { settings.addView(com.google.android.material.button.MaterialButton(requireContext(),null,com.google.android.material.R.attr.materialButtonOutlinedStyle).apply {text=label;minHeight=(48*resources.displayMetrics.density).toInt();AppTypography.apply(this);com.askway.app.ui.ActionButtonColors.outlined(this);setOnClickListener{action()}},android.widget.LinearLayout.LayoutParams(-1,-2)) }
        addAction("我的精选收藏") {(activity as? MainActivity)?.showDiscoveryFavorites()}
        addAction("我的社区收藏") {(activity as? MainActivity)?.showCommunityFavorites()}
        addAction("我的发布与审核进度") {(activity as? MainActivity)?.showCommunityMine()}
        addAction("外观主题") { val modes=arrayOf("跟随系统","浅色","深色");val keys=listOf("SYSTEM","LIGHT","DARK");AlertDialog.Builder(requireContext()).setTitle("外观主题").setSingleChoiceItems(modes,keys.indexOf(prefs.themeMode)){d,i->prefs.themeMode=keys[i];d.dismiss();androidx.appcompat.app.AppCompatDelegate.setDefaultNightMode(when(i){1->androidx.appcompat.app.AppCompatDelegate.MODE_NIGHT_NO;2->androidx.appcompat.app.AppCompatDelegate.MODE_NIGHT_YES;else->androidx.appcompat.app.AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM})}.show().also{AppTypography.bindDialog(it)} }
        settings.addView(android.widget.TextView(requireContext()).apply{text="问途 AskWay ${com.askway.app.BuildConfig.VERSION_NAME} · 构建 ${com.askway.app.BuildConfig.VERSION_CODE}\n局域网试用版 · 更新请向服务维护者获取安装包";AppTypography.apply(this);setTextColor(requireContext().getColor(R.color.ink_secondary))})
        render()
    }
    override fun onResume() {
        super.onResume()
        if (_binding != null) {binding.switchAlongRouteReminders.isChecked=prefs.alongRouteRemindersEnabled;render()}
    }
    override fun onDestroyView() {
        requests.advance(); authJob?.cancel(); cacheJob?.cancel(); serverJob?.cancel()
        _binding = null
        super.onDestroyView()
    }

    private fun authenticate(register: Boolean) {
        val account = binding.etAccount.text.toString().trim()
        val password = binding.etPassword.text.toString()
        if (account.isBlank() || password.isBlank()) { toast("请输入账号和密码"); return }
        authJob?.cancel(); cacheJob?.cancel()
        val request = requests.advance()
        val renewing = prefs.beginAuthentication(account, register)
        val origin = prefs.baseUrl
        val epoch = prefs.epoch
        fun current() = _binding != null && prefs.epoch == epoch && prefs.baseUrl == origin && requests.accepts(request)
        render(if (renewing) "正在更新登录，本机游览安排继续保留。" else "正在登录…")
        binding.btnLogin.isEnabled = false; binding.btnRegister.isEnabled = false
        authJob = viewLifecycleOwner.lifecycleScope.launch {
            try {
                val repository = TripRepository(ApiClient.createService(origin))
                val result = if (register) repository.register(account, password, account) else repository.login(account, password)
                if (!current()) return@launch
                when (result) {
                    is ApiResult.Success -> {
                        val user = result.data.user
                        prefs.installSession(origin, result.data.token, user.userId, user.account.ifBlank { account })
                        binding.etPassword.text?.clear()
                        render(if (register) "注册成功，可以开始规划旅行。" else "登录成功，可以继续规划或查看行程。")
                    }
                    is ApiResult.Business -> render(result.message + if (renewing) "；本机行程仍可使用。" else "")
                    is ApiResult.Transport -> render(result.message + if (renewing) "；本机行程仍可使用。" else "")
                }
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (error: Exception) { if (current()) render(error.message ?: "登录未完成，请重试。") }
            finally {
                if (_binding != null && requests.accepts(request)) {
                    binding.btnLogin.isEnabled = true; binding.btnRegister.isEnabled = true
                }
            }
        }
    }

    private fun render(message: String? = null) {
        if (_binding == null) return
        binding.tvAccountHeadline.text = prefs.account?.let { "你好，$it" } ?: "让旅行从这里开始"
        binding.tvAccountStatus.text = message ?: if (prefs.isLoggedIn) "账号已连接，旅行资料按账号保留。" else "登录后保存规划，在旅途中继续查看。"
        binding.btnLogin.text = if (prefs.isLoggedIn) "更新登录" else "登录"
        binding.btnLogout.visibility = if (prefs.isLoggedIn) View.VISIBLE else View.GONE
        binding.tvServer.text = prefs.baseUrl
        binding.tvCacheStatus.text = if (prefs.isLoggedIn) "正在读取本机资料…" else "登录对应账号后，可恢复本机已保存的旅行和进度。"
        readCacheStatus()
    }

    private fun readCacheStatus() {
        val session = prefs.session() ?: return
        cacheJob?.cancel()
        cacheJob = viewLifecycleOwner.lifecycleScope.launch {
            try {
                val history = TripCacheRepository(requireContext(), session.scope).history()
                if (_binding != null && prefs.isCurrent(session)) binding.tvCacheStatus.text =
                    "本机已保存 ${history.size} 份行程安排。活动、讲解文字与逐修订游览进度可离线恢复。"
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) { if (_binding != null && prefs.isCurrent(session)) binding.tvCacheStatus.text = "本机资料读取失败，可到行程页重试。" }
        }
    }

    private fun showServerDialog() {
        val input = DialogEditTextBinding.inflate(layoutInflater)
        input.tvLabel.text = "服务根地址（http 或 https）。真机填写服务电脑的局域网地址；先检查连接，成功后保存。"
        input.etInput.setText(prefs.baseUrl)
        var checked:String?=null
        val dialog=AlertDialog.Builder(requireContext()).setTitle("连接局域网服务").setView(input.root)
            .setPositiveButton("检查并保存",null).setNeutralButton("只检查",null).setNegativeButton("取消",null).create()
        fun check(save:Boolean) {
            val origin=try{SessionScope.normalizeOrigin(input.etInput.text.toString())}catch(e:IllegalArgumentException){input.etInput.error=e.message;return}
            serverJob?.cancel();val captured=prefs.epoch
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).isEnabled=false;dialog.getButton(AlertDialog.BUTTON_NEUTRAL).isEnabled=false
            input.tvLabel.text="正在连接服务…";input.etInput.isEnabled=false
            serverJob=viewLifecycleOwner.lifecycleScope.launch {
                try {
                    val response=ApiClient.createService(origin).health()
                    if(_binding==null||!dialog.isShowing||prefs.epoch!=captured)return@launch
                    require(response.code==0&&response.data?.status in setOf("up","ok")&&response.data?.service=="askway-server"){"地址可访问，但未返回可用的问途服务"}
                    checked=origin;input.tvLabel.text="连接成功 · 问途服务 ${response.data?.version.orEmpty()}"
                    if(save&&checked==SessionScope.normalizeOrigin(input.etInput.text.toString())) {
                        if(prefs.setServer(origin)){authJob?.cancel();cacheJob?.cancel();requests.advance();binding.etPassword.text?.clear();binding.btnLogin.isEnabled=true;binding.btnRegister.isEnabled=true}
                        render("连接已确认并保存。切换服务后请登录相应账号；原本机旅行按服务与账号保留。");dialog.dismiss()
                    }
                } catch(c:CancellationException){throw c} catch(e:Exception){if(dialog.isShowing)input.tvLabel.text=e.message?.takeIf{e is IllegalArgumentException}?:"连接失败。请确认手机与服务电脑在同一局域网、服务已启动，地址和端口正确。当前服务地址没有改变。"}
                finally{if(dialog.isShowing){input.etInput.isEnabled=true;dialog.getButton(AlertDialog.BUTTON_POSITIVE).isEnabled=true;dialog.getButton(AlertDialog.BUTTON_NEUTRAL).isEnabled=true}}
            }
        }
        dialog.setOnShowListener { dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener{check(true)};dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener{check(false)} }
        dialog.setOnDismissListener{serverJob?.cancel()}
        AppTypography.show(dialog)
    }
    private fun toast(text: String) { view?.let { AppTypography.message(it,text) } }
}
