package com.askway.app

import android.os.Bundle
import android.view.View
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.fragment.app.FragmentManager
import androidx.lifecycle.Lifecycle
import com.askway.app.account.AccountFragment
import com.askway.app.content.DiscoverFragment
import com.askway.app.content.CommunityFragment
import com.askway.app.content.Article
import com.askway.app.databinding.ActivityMainBinding
import com.askway.app.planning.PlanningFragment
import com.askway.app.trip.TripDetailFragment
import com.askway.app.trip.TripListFragment
import com.askway.app.map.RootFrameOwner
import com.askway.app.map.RootWindowFrameObserver
import com.askway.app.ui.typography.AppTypography

/** Five destinations with a focused tour page returning to its original destination. */
class MainActivity : AppCompatActivity(), RootFrameOwner {
    override var rootFrames:RootWindowFrameObserver?=null;private set

    private lateinit var binding: ActivityMainBinding
    private var selectedRoot = R.id.nav_discover
    private var updatingNavigation = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        rootFrames=RootWindowFrameObserver(window).also {it.start()}
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)
        setSupportActionBar(binding.toolbar)
        AppTypography.bind(binding.root, this)

        selectedRoot = savedInstanceState?.getInt(KEY_ROOT, R.id.nav_discover) ?: R.id.nav_discover
        binding.bottomNavigation.setOnItemSelectedListener { item ->
            if (!updatingNavigation) showRoot(item.itemId)
            true
        }
        binding.toolbar.setNavigationOnClickListener { onBackPressedDispatcher.onBackPressed() }
        supportFragmentManager.addOnBackStackChangedListener { updateChrome() }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (supportFragmentManager.backStackEntryCount > 0) supportFragmentManager.popBackStack()
                else if ((supportFragmentManager.findFragmentByTag(rootTag(selectedRoot)) as? com.askway.app.content.ContentFragment)?.handleBack()==true) return
                else if (selectedRoot != R.id.nav_discover) showRoot(R.id.nav_discover)
                else { isEnabled = false; onBackPressedDispatcher.onBackPressed(); isEnabled = true }
            }
        })
        if (savedInstanceState == null) showRoot(R.id.nav_discover) else updateChrome()
    }

    fun showDiscoveryFavorites() { showRoot(R.id.nav_discover); (supportFragmentManager.findFragmentByTag(rootTag(R.id.nav_discover)) as? DiscoverFragment)?.showFavorites() }
    fun shareSelectedPlaces(places:List<Pair<String,String>>) { showRoot(R.id.nav_community); (supportFragmentManager.findFragmentByTag(rootTag(R.id.nav_community)) as? CommunityFragment)?.startSharedPost(places) }
    fun showCommunityMine() { showRoot(R.id.nav_community); (supportFragmentManager.findFragmentByTag(rootTag(R.id.nav_community)) as? CommunityFragment)?.showMine() }
    fun showCommunityFavorites() { showRoot(R.id.nav_community); (supportFragmentManager.findFragmentByTag(rootTag(R.id.nav_community)) as? CommunityFragment)?.showFavorites() }
    fun previewDiscovery(article:Article) { showPlanning(); (supportFragmentManager.findFragmentByTag(rootTag(R.id.nav_planning)) as? PlanningFragment)?.requestDiscoveryPreview(article) }
    fun showPlanning() = showRoot(R.id.nav_planning)
    fun showTripList() = showRoot(R.id.nav_trips)
    fun showAccount() = showRoot(R.id.nav_account)

    fun showTripDetail() {
        if (supportFragmentManager.isStateSaved || supportFragmentManager.backStackEntryCount > 0) return
        val transaction = supportFragmentManager.beginTransaction()
        supportFragmentManager.findFragmentByTag(rootTag(selectedRoot))?.let {
            transaction.hide(it).setMaxLifecycle(it, Lifecycle.State.STARTED)
        }
        transaction.add(R.id.fragment_container, TripDetailFragment(), TAG_DETAIL)
            .addToBackStack(TAG_DETAIL)
            .commit()
    }

    private fun showRoot(id: Int) {
        if (supportFragmentManager.isStateSaved) return
        supportFragmentManager.popBackStackImmediate(null, FragmentManager.POP_BACK_STACK_INCLUSIVE)
        selectedRoot = if (id in listOf(R.id.nav_discover, R.id.nav_community, R.id.nav_planning, R.id.nav_trips, R.id.nav_account)) id else R.id.nav_planning
        val tag = rootTag(selectedRoot)
        val fragment = supportFragmentManager.findFragmentByTag(tag) ?: when (selectedRoot) {
            R.id.nav_discover -> DiscoverFragment()
            R.id.nav_community -> CommunityFragment()
            R.id.nav_trips -> TripListFragment()
            R.id.nav_account -> AccountFragment()
            else -> PlanningFragment()
        }
        val transaction = supportFragmentManager.beginTransaction()
        supportFragmentManager.fragments.filter { it.tag?.startsWith("root_") == true && it != fragment }.forEach {
            transaction.hide(it).setMaxLifecycle(it, Lifecycle.State.STARTED)
        }
        if (fragment.isAdded) transaction.show(fragment) else transaction.add(R.id.fragment_container, fragment, tag)
        transaction.setMaxLifecycle(fragment, Lifecycle.State.RESUMED)
            .setPrimaryNavigationFragment(fragment).commitNow()
        updateChrome()
    }

    private fun rootTag(id: Int) = "root_$id"

    private fun updateChrome() {
        val tour = supportFragmentManager.backStackEntryCount > 0
        supportActionBar?.title = if (tour) "现场游览" else when (selectedRoot) {
            R.id.nav_discover -> "发现"
            R.id.nav_community -> "社区"
            R.id.nav_trips -> "我的行程"
            R.id.nav_account -> "我的"
            else -> "问途"
        }
        supportActionBar?.subtitle = null
        binding.toolbar.navigationIcon = if (tour) getDrawable(R.drawable.ic_askway_back) else null
        binding.toolbar.navigationContentDescription = if (tour) "返回" else null
        binding.bottomNavigation.visibility = if (tour) View.GONE else View.VISIBLE
        updatingNavigation = true
        binding.bottomNavigation.selectedItemId = selectedRoot
        updatingNavigation = false
    }

    override fun onSaveInstanceState(outState: Bundle) {
        outState.putInt(KEY_ROOT, selectedRoot)
        super.onSaveInstanceState(outState)
    }

    override fun onDestroy(){rootFrames?.close();rootFrames=null;super.onDestroy()}

    companion object {
        private const val TAG_DETAIL = "trip_detail"
        private const val KEY_ROOT = "selected_root"
    }
}
