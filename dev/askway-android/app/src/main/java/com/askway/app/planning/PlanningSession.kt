package com.askway.app.planning

import androidx.lifecycle.ViewModel

/** Configuration changes retain online proofs only in memory; process death restores the owned draft. */
class PlanningSession : ViewModel() {
    var repository: PlanningRepository? = null
}
