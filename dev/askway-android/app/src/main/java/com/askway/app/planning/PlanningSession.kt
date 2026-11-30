package com.askway.app.planning

import androidx.lifecycle.ViewModel

/** Configuration changes retain online proofs only in memory; process death restores the owned draft. */
class PlanningSession : ViewModel() {
    var pendingDiscovery: com.askway.app.content.Article? = null
    var discoveryBody: com.askway.app.content.DiscoveryApply? = null
    var discoveryRequestId: String = ""
    var discoveryEpoch: Long = -1
    var repository: PlanningRepository? = null
}
