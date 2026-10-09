package com.askway.app.trip

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import com.askway.app.MainActivity
import com.askway.app.R
import com.askway.app.data.*
import com.askway.app.data.local.TripCacheRepository
import com.askway.app.databinding.DialogEditTextBinding
import com.askway.app.databinding.FragmentTripListBinding
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/** Queries do not replace the selected execution version. All results are fenced to one identity. */
class TripListFragment : Fragment() {
    private var _binding: FragmentTripListBinding? = null
    private val binding get() = _binding!!
    private lateinit var prefs: AppPrefs
    private lateinit var previewAdapter: ActivityAdapter
    private var execution: TripSnapshot? = null
    private var latest: TripSnapshot? = null
    private var loadJob: Job? = null
    private var authJob: Job? = null
    private val requests = RequestGeneration()

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        _binding = FragmentTripListBinding.inflate(inflater,container,false)
        return binding.root
    }
    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        prefs = AppPrefs.get(requireContext())
        previewAdapter = ActivityAdapter(object : ActivityAdapter.Listener {
            override fun onToggleArrived(spot: Spot) { toast("进入执行后可标记到达") }
            override fun onPlay(spot: Spot) { toast("进入执行后可播放讲解") }
        })
        binding.rvSpots.layoutManager = LinearLayoutManager(requireContext())
        binding.rvSpots.adapter = previewAdapter
        binding.rvSpots.isNestedScrollingEnabled = false
        binding.etAccount.setText(prefs.account ?: "")
        binding.btnLogin.setOnClickListener { authenticate(false) }
        binding.btnRegister.setOnClickListener { authenticate(true) }
        binding.btnRefresh.setOnClickListener { refreshLatest() }
        binding.btnEnter.setOnClickListener { enterExecution() }
        binding.btnWarnings.setOnClickListener {
            (latest ?: execution)?.let { WarningsDialog.show(requireContext(),it.warnings) }
        }
        binding.btnSetBaseUrl.setOnClickListener { showBaseUrlDialog() }
        render()
        restoreLocal()
    }
    override fun onDestroyView() {
        requests.advance()
        loadJob?.cancel(); authJob?.cancel()
        _binding = null
        super.onDestroyView()
    }
    private fun valid(session: SessionContext, request: Long): Boolean =
        _binding != null && prefs.isCurrent(session) && requests.accepts(request)

    private fun restoreLocal(refreshAfter: Boolean = false) {
        val session = prefs.session() ?: return
        val request = requests.advance()
        loadJob?.cancel()
        TripSession.activate(session.scope.key)
        execution = TripSession.execution(session.scope.key)
        latest = TripSession.latest(session.scope.key)
        binding.btnRefresh.isEnabled = false
        loadJob = viewLifecycleOwner.lifecycleScope.launch {
            try {
                val saved = TripCacheRepository(requireContext(),session.scope).restore()
                if (!valid(session,request)) return@launch
                execution = execution ?: saved.execution
                latest = latest ?: saved.latest
                execution?.let { TripSession.select(session.scope.key,it) }
                TripSession.offer(session.scope.key,latest)
                render(if (execution != null) "本地安排已恢复，可继续执行" else null)
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) { if (valid(session,request)) render("本地安排读取失败，可重试云端读取") }
            finally { if (valid(session,request)) binding.btnRefresh.isEnabled = true }
            if (refreshAfter && valid(session,request)) fetch(session,request)
        }
    }

    private fun authenticate(register: Boolean) {
        val account = binding.etAccount.text.toString().trim()
        val password = binding.etPassword.text.toString()
        if (account.isBlank() || password.isBlank()) { toast("请输入账号和密码"); return }
        loadJob?.cancel(); authJob?.cancel()
        requests.advance()
        prefs.clearSession()
        execution = null; latest = null
        render("正在登录，旧账号行程已从页面清除")
        val origin = prefs.baseUrl
        val epoch = prefs.epoch
        binding.btnLogin.isEnabled = false; binding.btnRegister.isEnabled = false
        authJob = viewLifecycleOwner.lifecycleScope.launch {
            try {
                val repository = TripRepository(ApiClient.createService(origin))
                val result = if (register) repository.register(account,password,account) else repository.login(account,password)
                if (_binding == null || epoch != prefs.epoch || origin != prefs.baseUrl) return@launch
                when (result) {
                    is ApiResult.Success -> {
                        val user = result.data.user
                        prefs.installSession(origin,result.data.token,user.userId,user.account.ifBlank { account })
                        binding.etPassword.text?.clear()
                        render("登录成功")
                        restoreLocal(refreshAfter = true)
                    }
                    is ApiResult.Business -> render(result.message)
                    is ApiResult.Transport -> render(result.message)
                }
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (error: IllegalArgumentException) { if (_binding != null) render(error.message ?: "登录响应不完整") }
            finally {
                _binding?.btnLogin?.isEnabled = true
                _binding?.btnRegister?.isEnabled = true
            }
        }
    }

    private fun refreshLatest() {
        val session = prefs.session() ?: run { render("请先登录"); return }
        val request = requests.advance()
        loadJob?.cancel()
        loadJob = viewLifecycleOwner.lifecycleScope.launch { fetch(session,request) }
    }
    private suspend fun fetch(session: SessionContext, request: Long) {
        if (!valid(session,request)) return
        binding.btnRefresh.isEnabled = false
        binding.tvVersionStatus.text = "正在查询云端最新版本，已选执行版保持不变"
        try {
            when (val result = TripRepository(ApiClient.createService(session),session.scope.userId).fetchLatest()) {
                is ApiResult.Success -> {
                    if (!valid(session,request)) return
                    // Persist first, then publish. A failed disk write must not pretend recovery is available.
                    TripCacheRepository(requireContext(),session.scope).cacheLatest(result.data)
                    if (!valid(session,request)) return
                    latest = result.data
                    TripSession.offer(session.scope.key,latest)
                    render(if (latest == null) "云端暂无行程；本地执行安排仍保留" else "云端查询完成")
                }
                is ApiResult.Business -> if (valid(session,request)) {
                    if (result.code == ErrorCodes.UNAUTHORIZED) {
                        prefs.clearSession(); execution = null; latest = null
                        render("登录已过期，请重新登录")
                    } else render(result.message)
                }
                is ApiResult.Transport -> if (valid(session,request)) render("网络读取失败；可继续本地执行安排")
            }
        } catch (cancelled: CancellationException) { throw cancelled }
        catch (_: Exception) { if (valid(session,request)) render("本地保存失败，请重试；原执行安排保留") }
        finally { if (_binding != null && prefs.isCurrent(session)) binding.btnRefresh.isEnabled = true }
    }

    private fun render(message: String? = null) {
        if (_binding == null) return
        binding.tvBaseUrl.text = "后端：${prefs.baseUrl}"
        binding.tvLoginStatus.text = if (prefs.isLoggedIn) "已登录：${prefs.account}" else "尚未登录"
        val current = execution
        val queried = latest
        val preview = queried ?: current
        val versions = buildString {
            append(current?.let { "执行版 V${it.versionNo}" } ?: "尚未选择执行版")
            append(queried?.let { " · 查询版 V${it.versionNo}" } ?: "")
            if (message != null) append("\n$message")
        }
        binding.tvVersionStatus.text = if (prefs.isLoggedIn) versions else message ?: "登录后读取行程"
        binding.tvSummary.text = preview?.let {
            val terminal = it.destination?.name?.let { name -> "\n终点：$name" } ?: "\n历史安排未保存终点"
            val summary = if (it.offline && !it.hasOwnedRouteEstimate) "${it.spots.size} 个景点 · 本地安排（不含在线路线估计）"
                else if (it.offline) "${it.spots.size} 个景点 · 已保存自有估算：${it.summary.totalMinutes} 分钟 · 估计 ${it.summary.totalFee} 元"
                else "${it.spots.size} 个景点 · ${it.summary.totalMinutes} 分钟 · 估计 ${it.summary.totalFee} 元"
            summary + terminal + if (it.warnings.isNotEmpty()) "\n待核实 ${it.warnings.size} 项，请查看完整提示" else ""
        } ?: ""
        val warningCount = preview?.warnings?.size ?: 0
        binding.btnWarnings.visibility = if (warningCount > 0) View.VISIBLE else View.GONE
        binding.btnWarnings.text = "查看全部核实提示（$warningCount 项）"
        previewAdapter.timeZone = preview?.timeZone
        previewAdapter.routeEstimatesAvailable = preview?.routeEstimatesAvailable == true
        previewAdapter.submit(preview?.spots.orEmpty(),emptySet(),emptySet())
        binding.btnEnter.isEnabled = prefs.isLoggedIn && (current?.spots?.isNotEmpty() == true || queried?.spots?.isNotEmpty() == true)
        binding.btnEnter.text = current?.let { "继续 V${it.versionNo} / 选择查询版" } ?: "选择此版本进入执行"
        binding.btnRefresh.isEnabled = prefs.isLoggedIn
    }

    private fun enterExecution() {
        val session = prefs.session() ?: return
        val current = execution
        val queried = latest
        if (current != null && queried != null && current.versionId != queried.versionId) {
            val epoch = session.epoch
            viewLifecycleOwner.lifecycleScope.launch {
                val count = try { TripCacheRepository(requireContext(),session.scope).progressCount(current.versionId) }
                catch (cancelled: CancellationException) { throw cancelled }
                catch (_: Exception) {
                    if (_binding != null && prefs.epoch == epoch) toast("当前进度读取失败，请重试后再切换")
                    return@launch
                }
                if (_binding == null || prefs.epoch != epoch) return@launch
                AlertDialog.Builder(requireContext()).setTitle("选择执行版本")
                    .setMessage("正在执行 V${current.versionNo}，已有 $count 项进度。查询到 V${queried.versionNo}。切换后各版本进度分别保留。")
                    .setPositiveButton("切换到 V${queried.versionNo}") { _,_ -> selectAndEnter(session,queried) }
                    .setNegativeButton("继续 V${current.versionNo}") { _,_ -> selectAndEnter(session,current) }
                    .setNeutralButton("取消",null).show()
            }
        } else (current ?: queried)?.let { selectAndEnter(session,it) }
    }
    private fun selectAndEnter(session: SessionContext, snapshot: TripSnapshot) {
        if (!prefs.isCurrent(session)) return
        binding.btnEnter.isEnabled = false
        viewLifecycleOwner.lifecycleScope.launch {
            try {
                TripCacheRepository(requireContext(),session.scope).select(snapshot)
                if (_binding == null || !prefs.isCurrent(session)) return@launch
                TripSession.select(session.scope.key,snapshot)
                execution = snapshot
                (activity as? MainActivity)?.showTripDetail()
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) { if (_binding != null) { render("执行选择保存失败，请重试"); toast("没有切换执行版本") } }
        }
    }

    private fun showBaseUrlDialog() {
        val input = DialogEditTextBinding.inflate(layoutInflater)
        input.tvLabel.text = "服务器根地址（http 或 https）"
        input.etInput.setText(prefs.baseUrl)
        AlertDialog.Builder(requireContext()).setTitle("设置后端地址").setView(input.root)
            .setPositiveButton("保存") { _,_ ->
                try {
                    if (prefs.setServer(input.etInput.text.toString())) {
                        loadJob?.cancel(); authJob?.cancel(); requests.advance()
                        execution = null; latest = null
                        binding.etPassword.text?.clear()
                        binding.btnLogin.isEnabled = true; binding.btnRegister.isEnabled = true
                        render("服务器已更换，请重新登录")
                    }
                } catch (error: IllegalArgumentException) { toast(error.message ?: "地址格式不正确") }
            }.setNegativeButton("取消",null).show()
    }
    private fun toast(text: String) { context?.let { Toast.makeText(it,text,Toast.LENGTH_SHORT).show() } }
}
