package com.askway.app.location

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.fragment.app.Fragment

/**
 * PermissionHelper —— 定位权限申请与兜底（E-AC4 / E-AC1）。
 *
 * 提供：
 *   - [hasLocationPermission]：是否已授权
 *   - [buildLauncher]：构造 ActivityResult 启动器（现代化权限申请）
 *   - [deniedMessage]：权限被拒后的可读兜底话术
 */
object PermissionHelper {
    fun hasPreciseLocation(context: Context): Boolean = ContextCompat.checkSelfPermission(
        context,Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED

    /** 定位权限集合（精确定位 + 粗略定位）。 */
    val LOCATION_PERMISSIONS: Array<String> = arrayOf(
        Manifest.permission.ACCESS_FINE_LOCATION,
        Manifest.permission.ACCESS_COARSE_LOCATION
    )

    /**
     * 是否已授予定位权限（精确或粗略任一即可）。
     * @param context 上下文
     * @return 是否已授权
     */
    fun hasLocationPermission(context: Context): Boolean {
        val fine = ContextCompat.checkSelfPermission(
            context, Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(
            context, Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    /**
     * 是否应展示权限理由（用户曾拒绝但未勾选「不再询问」）。
     * @param activity 宿主 Activity
     * @return 是否应展示理由
     */
    fun shouldShowRationale(activity: Activity): Boolean {
        val fine = activity.shouldShowRequestPermissionRationale(Manifest.permission.ACCESS_FINE_LOCATION)
        val coarse = activity.shouldShowRequestPermissionRationale(Manifest.permission.ACCESS_COARSE_LOCATION)
        return fine || coarse
    }

    /**
     * 构造定位权限申请启动器。
     *
     * @param fragment 宿主 Fragment
     * @param onResult 结果回调：(granted 是否授权, permanentlyDenied 是否永久拒绝)
     * @return ActivityResultLauncher
     */
    fun buildLauncher(
        fragment: Fragment,
        onResult: (granted: Boolean, permanentlyDenied: Boolean) -> Unit
    ): ActivityResultLauncher<Array<String>> {
        return fragment.registerForActivityResult(
            ActivityResultContracts.RequestMultiplePermissions()
        ) { result ->
            val granted = result[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
                result[Manifest.permission.ACCESS_COARSE_LOCATION] == true
            val permanentlyDenied = !granted && !shouldShowRationale(fragment.requireActivity())
            onResult(granted, permanentlyDenied)
        }
    }

    /**
     * 权限被拒后的兜底提示话术。
     * @param permanentlyDenied 是否永久拒绝
     * @return 可读中文提示
     */
    fun deniedMessage(permanentlyDenied: Boolean): String =
        if (permanentlyDenied) {
            "定位权限已被永久拒绝，位置预览与我的位置选点不可用。仍可搜索、库内或手动选点及手动讲解；如需定位，可到应用系统设置开启权限。"
        } else {
            "未授予定位权限，位置预览与我的位置选点不可用。仍可搜索、库内或手动选点、手动播放和确认到达。"
        }
}
