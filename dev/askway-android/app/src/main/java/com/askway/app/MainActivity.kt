package com.askway.app

import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import com.askway.app.databinding.ActivityMainBinding
import com.askway.app.trip.TripDetailFragment
import com.askway.app.trip.TripListFragment

/**
 * MainActivity —— 单 Activity 入口，承载行程列表与行程执行两个 Fragment。
 *
 * 导航方式：手动 FragmentTransaction（列表 ⇄ 执行），执行页入返回栈。
 */
class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)
        setSupportActionBar(binding.toolbar)

        supportFragmentManager.addOnBackStackChangedListener { updateSubtitle() }

        if (savedInstanceState == null) {
            showTripList()
        }
    }

    /** 展示行程列表页。 */
    fun showTripList() {
        supportFragmentManager.beginTransaction()
            .replace(R.id.fragment_container, TripListFragment())
            .commit()
    }

    /** 展示行程执行页（入返回栈）。 */
    fun showTripDetail() {
        supportFragmentManager.beginTransaction()
            .replace(R.id.fragment_container, TripDetailFragment())
            .addToBackStack(TAG_DETAIL)
            .commit()
    }

    private fun updateSubtitle() {
        val onDetail = supportFragmentManager.backStackEntryCount > 0
        supportActionBar?.subtitle = if (onDetail) "行程执行" else "行程列表"
    }

    @Deprecated("Deprecated in Java", ReplaceWith("onBackPressedDispatcher.onBackPressed()"))
    override fun onBackPressed() {
        if (supportFragmentManager.backStackEntryCount > 0) {
            supportFragmentManager.popBackStack()
        } else {
            @Suppress("DEPRECATION")
            super.onBackPressed()
        }
    }

    companion object {
        private const val TAG_DETAIL = "trip_detail"
    }
}
