param(
    [string]$ReadOnlyDependencyRoot = (Join-Path $env:USERPROFILE '.gradle\caches\modules-2\files-2.1'),
    [string]$JavaExecutable = 'java',
    [ValidatePattern('^[A-Za-z0-9_-]+$')][string]$RunName = 'latest'
)
$ErrorActionPreference = 'Stop'
$androidRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$testRoot = Join-Path $androidRoot ".agent_tmp\pure-jvm-tests\$RunName"
$tempRoot = Join-Path $testRoot 'tmp'
$javaUserRoot = Join-Path $testRoot 'java-home'
$outputRoot = Join-Path $testRoot 'classes'
$stubsOutputRoot = Join-Path $testRoot 'android-stubs'
$resolvedJava = (Get-Command $JavaExecutable -CommandType Application -ErrorAction Stop).Source
$javacExecutable = Join-Path ([IO.Path]::GetDirectoryName($resolvedJava)) ('javac' + [IO.Path]::GetExtension($resolvedJava))
if (-not (Test-Path -LiteralPath $javacExecutable -PathType Leaf)) {
    throw 'The existing Java executable must belong to a JDK with javac; no installation is attempted.'
}

# Read existing compiler/runtime dependencies at exact paths; this script never invokes a package manager.
$jarPaths = @{
    compiler = 'org.jetbrains.kotlin\kotlin-compiler-embeddable\1.9.24\78dab849090e6c5e2eadb6e59a11cdc28fb67a08\kotlin-compiler-embeddable-1.9.24.jar'
    stdlib = 'org.jetbrains.kotlin\kotlin-stdlib\1.9.24\9928532f12c66ad816a625b3f9984f8368ca6d2b\kotlin-stdlib-1.9.24.jar'
    script = 'org.jetbrains.kotlin\kotlin-script-runtime\1.9.24\96771497da90fbc5af1c90fce148db2595a62502\kotlin-script-runtime-1.9.24.jar'
    reflect = 'org.jetbrains.kotlin\kotlin-reflect\1.6.10\1cbe9c92c12a94eea200d23c2bbaedaf3daf5132\kotlin-reflect-1.6.10.jar'
    trove = 'org.jetbrains.intellij.deps\trove4j\1.0.20200330\3afb14d5f9ceb459d724e907a21145e8ff394f02\trove4j-1.0.20200330.jar'
    annotations = 'org.jetbrains\annotations\13.0\919f0dfe192fb4e063e7dacadee7f8bb9a2672a9\annotations-13.0.jar'
    junit = 'junit\junit\4.13.2\8ac9e16d933b6fb43bc7f576336b8f4d7eb5ba12\junit-4.13.2.jar'
    hamcrest = 'org.hamcrest\hamcrest-core\1.3\42a25dc3219429f0e5d060061f71acb49bf010a0\hamcrest-core-1.3.jar'
    retrofit = 'com.squareup.retrofit2\retrofit\2.11.0\6ca8c6caf842271f3232e075519fe04081ef7069\retrofit-2.11.0.jar'
    gsonConverter = 'com.squareup.retrofit2\converter-gson\2.11.0\9d1fe9d1662de0548e08e293041140a8e4026f81\converter-gson-2.11.0.jar'
    gson = 'com.google.code.gson\gson\2.10.1\b3add478d4382b78ea20b1671390a858002feb6c\gson-2.10.1.jar'
    okhttp = 'com.squareup.okhttp3\okhttp\4.12.0\2f4525d4a200e97e1b87449c2cd9bd2e25b7e8cd\okhttp-4.12.0.jar'
    okio = 'com.squareup.okio\okio-jvm\3.6.0\5600569133b7bdefe1daf9ec7f4abeb6d13e1786\okio-jvm-3.6.0.jar'
    coroutines = 'org.jetbrains.kotlinx\kotlinx-coroutines-core-jvm\1.8.1\bb0e192bd7c2b6b8217440d36e9758e377e450\kotlinx-coroutines-core-jvm-1.8.1.jar'
}
$jars = @{}
foreach ($name in $jarPaths.Keys) {
    $jar = Join-Path $ReadOnlyDependencyRoot $jarPaths[$name]
    if (-not (Test-Path -LiteralPath $jar -PathType Leaf)) {
        throw "Missing read-only dependency: $jar. Supply an existing cache through -ReadOnlyDependencyRoot."
    }
    $jars[$name] = $jar
}
$compilerClasspath = @($jars.compiler,$jars.stdlib,$jars.script,$jars.reflect,$jars.trove,$jars.annotations) -join [IO.Path]::PathSeparator
$testClasspath = @($stubsOutputRoot,$jars.stdlib,$jars.junit,$jars.hamcrest,$jars.annotations,$jars.retrofit,$jars.gsonConverter,$jars.gson,$jars.okhttp,$jars.okio,$jars.coroutines) -join [IO.Path]::PathSeparator
$jvmOptions = @('-XX:-UsePerfData', "-Djava.io.tmpdir=$tempRoot", "-Duser.home=$javaUserRoot", "-Didea.system.path=$javaUserRoot\idea-system", "-Didea.config.path=$javaUserRoot\idea-config", "-XX:ErrorFile=$testRoot\hs_err_pid%p.log")
$sources = @(
    'app\src\main\java\com\askway\app\trip\RouteCountLabel.kt',
    'app\src\test\java\com\askway\app\trip\RouteCountLabelTest.kt',
    'app\src\main\java\com\askway\app\content\ContentDraftState.kt',
    'app\src\test\java\com\askway\app\content\ContentDraftRecoveryTest.kt',
    'scripts\jvm-tests\ContentHttpContractTest.kt',
    'app\src\main\java\com\askway\app\content\ContentModels.kt',
    'app\src\test\java\com\askway\app\content\ContentPrivacyContractTest.kt',
    'app\src\main\java\com\askway\app\content\ContentApi.kt',
    'app\src\main\java\com\askway\app\ui\typography\TextScale.kt',
    'app\src\main\java\com\askway\app\ui\typography\DateTimeInput.kt',
    'app\src\test\java\com\askway\app\ui\typography\DateTimeInputTest.kt',
    'app\src\main\java\com\askway\app\ui\typography\TextScalePreference.kt',
    'app\src\main\java\com\askway\app\ui\typography\TypographyResources.kt',
    'app\src\main\java\com\askway\app\ui\typography\TypographyBinding.kt',
    'app\src\main\java\com\askway\app\ui\typography\TypographyTree.kt',
    'app\src\main\java\com\askway\app\ui\typography\GlyphFrame.kt',
    'app\src\main\java\com\askway\app\ui\typography\MapLabelLayout.kt',
    'app\src\main\java\com\askway\app\ui\typography\TypographyRefreshGate.kt',
    'app\src\test\java\com\askway\app\ui\typography\TextScalePreferenceTest.kt',
    'app\src\test\java\com\askway\app\ui\typography\TypographyResourcesTest.kt',
    'app\src\test\java\com\askway\app\ui\typography\TypographyBindingTest.kt',
    'app\src\test\java\com\askway\app\ui\typography\TypographyTreeTest.kt',
    'app\src\test\java\com\askway\app\ui\typography\GlyphFrameTest.kt',
    'app\src\test\java\com\askway\app\ui\typography\MapLabelLayoutTest.kt',
    'app\src\test\java\com\askway\app\ui\typography\TypographyRefreshGateTest.kt',
    'scripts\jvm-tests\TextScaleSessionTest.kt',
    'app\src\main\java\com\askway\app\location\GeoUtils.kt',
    'app\src\main\java\com\askway\app\location\CoordinateTransform.kt',
    'app\src\main\java\com\askway\app\guide\TriggerEngine.kt',
    'app\src\main\java\com\askway\app\guide\GuideLocationConsumer.kt',
    'app\src\main\java\com\askway\app\guide\AlongRouteReminderEngine.kt',
    'app\src\main\java\com\askway\app\guide\AlongRouteReminderMotion.kt',
    'app\src\main\java\com\askway\app\guide\AlongRouteReminderSession.kt',
    'app\src\main\java\com\askway\app\guide\AlongRouteReminderAdapter.kt',
    'app\src\test\java\com\askway\app\guide\AlongRouteReminderEngineTest.kt',
    'app\src\test\java\com\askway\app\guide\AlongRouteReminderMotionTest.kt',
    'app\src\test\java\com\askway\app\guide\AlongRouteReminderSessionTest.kt',
    'app\src\test\java\com\askway\app\guide\AlongRouteReminderLifecycleTest.kt',
    'app\src\test\java\com\askway\app\guide\ForegroundGuideIntegrationTest.kt',
    'app\src\main\java\com\askway\app\data\AskWayApi.kt',
    'app\src\main\java\com\askway\app\data\VersionRefreshApi.kt',
    'app\src\main\java\com\askway\app\data\dto\VersionRefreshIntentDto.kt',
    'app\src\main\java\com\askway\app\trip\VersionOnlineRefreshOperation.kt',
    'app\src\test\java\com\askway\app\trip\VersionOnlineRefreshOperationTest.kt',
    'app\src\main\java\com\askway\app\data\PlanningApi.kt',
    'app\src\main\java\com\askway\app\data\ApiClient.kt',
    'app\src\main\java\com\askway\app\data\MapApi.kt',
    'app\src\main\java\com\askway\app\data\JourneyApi.kt',
    'app\src\main\java\com\askway\app\data\WaypointSuggestionApi.kt',
    'app\src\main\java\com\askway\app\data\dto\WaypointSuggestionDto.kt',
    'app\src\main\java\com\askway\app\planning\WaypointSuggestionState.kt',
    'app\src\test\java\com\askway\app\planning\WaypointSuggestionStateTest.kt',
    'app\src\test\java\com\askway\app\planning\WaypointSuggestionApiContractTest.kt',
    'app\src\main\java\com\askway\app\data\dto\PlanningDto.kt',
    'app\src\main\java\com\askway\app\data\dto\RouteStopDto.kt',
    'app\src\main\java\com\askway\app\data\dto\AlongRoutePoiDto.kt',
    'app\src\main\java\com\askway\app\data\dto\JourneyDto.kt',
    'app\src\main\java\com\askway\app\planning\PlanningState.kt',
    'app\src\main\java\com\askway\app\planning\RouteStopEditState.kt',
    'app\src\main\java\com\askway\app\planning\RouteStopInputController.kt',
    'app\src\test\java\com\askway\app\planning\RouteStopInputControllerTest.kt',
    'app\src\main\java\com\askway\app\planning\PlaceSearchRepository.kt',
    'app\src\main\java\com\askway\app\data\dto\PlaceSearchDto.kt',
    'app\src\test\java\com\askway\app\planning\PlaceSearchRepositoryTest.kt',
    'app\src\test\java\com\askway\app\planning\PointSelectionSharedContractTest.kt',
    'app\src\test\java\com\askway\app\map\AlongRoutePoiContractTest.kt',
    'app\src\test\java\com\askway\app\map\AlongRoutePoiStateTest.kt',
    'app\src\test\java\com\askway\app\map\AlongRoutePoiGeometryTest.kt',
    'app\src\test\java\com\askway\app\planning\AlongRouteSelectionTest.kt',
    'app\src\test\java\com\askway\app\planning\AlongRouteColdHandoffTest.kt',
    'app\src\test\java\com\askway\app\planning\AlongRoutePlanningContextTest.kt',
    'app\src\test\java\com\askway\app\trip\AlongRouteCrossEndTest.kt',
    'app\src\test\java\com\askway\app\planning\RouteStopEditStateTest.kt',
    'app\src\main\java\com\askway\app\planning\PlanningMapSpots.kt',
    'app\src\main\java\com\askway\app\data\local\TripCacheRepository.kt',
    'scripts\jvm-tests\RoomTripCacheStore.kt',
    'app\src\androidTest\java\com\askway\app\trip\IsolatedRoomTestContext.kt',
    'scripts\jvm-tests\RoomTestContextRoutingTest.kt',
    'app\src\main\java\com\askway\app\planning\PlanningRepository.kt',
    'app\src\main\java\com\askway\app\data\ApiResult.kt',
    'app\src\main\java\com\askway\app\data\dto\ApiResponse.kt',
    'app\src\main\java\com\askway\app\data\dto\AuthDto.kt',
    'app\src\main\java\com\askway\app\data\dto\ContentDto.kt',
    'app\src\main\java\com\askway\app\data\dto\TripDto.kt',
    'app\src\main\java\com\askway\app\data\dto\TravelModes.kt',
    'app\src\main\java\com\askway\app\trip\TripModels.kt',
    'app\src\main\java\com\askway\app\trip\JourneyGrouping.kt',
    'app\src\main\java\com\askway\app\trip\TripRepository.kt',
    'app\src\main\java\com\askway\app\trip\SavedTripCache.kt',
    'app\src\test\java\com\askway\app\map\MapDirectionMarkerTest.kt',
    'app\src\test\java\com\askway\app\trip\RouteStepInstructionTest.kt',
    'app\src\test\java\com\askway\app\trip\SavedTripCacheTest.kt',
    'app\src\main\java\com\askway\app\trip\TripSession.kt',
    'app\src\main\java\com\askway\app\trip\ExecutionRefresh.kt',
    'app\src\main\java\com\askway\app\map\MapScene.kt',
    'app\src\main\java\com\askway\app\map\MapRouteGeometry.kt',
    'app\src\main\java\com\askway\app\map\AlongRoutePoiState.kt',
    'app\src\main\java\com\askway\app\map\AlongRoutePoiGeometry.kt',
    'app\src\main\java\com\askway\app\map\AlongRoutePoiController.kt',
    'app\src\main\java\com\askway\app\planning\AlongRouteSelectionIntent.kt',
    'app\src\main\java\com\askway\app\map\RouteGeometryRefresher.kt',
    'app\src\main\java\com\askway\app\map\MapLoadGate.kt',
    'app\src\main\java\com\askway\app\map\RootFirstFrameGate.kt',
    'app\src\test\java\com\askway\app\map\RootFirstFrameGateTest.kt',
    'app\src\main\java\com\askway\app\trip\TimeFormat.kt',
    'app\src\main\java\com\askway\app\trip\OwnedSnapshotCodec.kt',
    'app\src\main\java\com\askway\app\trip\NavigationLinks.kt',
    'app\src\main\java\com\askway\app\trip\RouteDetails.kt',
    'app\src\main\java\com\askway\app\data\SessionScope.kt',
    'app\src\main\java\com\askway\app\data\AppPrefs.kt',
    'app\src\main\java\com\askway\app\data\AlongRouteReminderPreference.kt',
    'app\src\test\java\com\askway\app\data\AlongRouteReminderPreferenceTest.kt',
    'app\src\main\java\com\askway\app\location\LocationFixGate.kt',
    'app\src\main\java\com\askway\app\location\LocationDisplayGate.kt',
    'app\src\main\java\com\askway\app\location\LocationStatusOwner.kt',
    'app\src\test\java\com\askway\app\location\LocationStatusRecoveryTest.kt',
    'app\src\main\java\com\askway\app\location\ForegroundLocationController.kt',
    'app\src\main\java\com\askway\app\time\CallbackScheduler.kt',
    'app\src\test\java\com\askway\app\testing\ManualCallbackScheduler.kt',
    'app\src\test\java\com\askway\app\location\ForegroundExpiryTest.kt',
    'app\src\main\java\com\askway\app\map\MapFollowState.kt',
    'app\src\main\java\com\askway\app\map\MapTouchGestures.kt',
    'app\src\test\java\com\askway\app\map\MapTouchGesturesTest.kt',
    'app\src\test\java\com\askway\app\location\ForegroundLocationControllerTest.kt',
    'app\src\test\java\com\askway\app\map\MapFollowStateTest.kt',
    'app\src\test\java\com\askway\app\location\LocationDisplayGateTest.kt',
    'app\src\main\java\com\askway\app\guide\PlaybackSequence.kt',
    'app\src\main\java\com\askway\app\guide\AudioPlayer.kt',
    'app\src\test\java\com\askway\app\trip\TripRepositoryTest.kt',
    'app\src\test\java\com\askway\app\trip\RouteStopContractTest.kt',
    'app\src\test\java\com\askway\app\trip\WaypointModeContractTest.kt',
    'app\src\test\java\com\askway\app\trip\RouteStopCacheRoundtripTest.kt',
    'app\src\test\java\com\askway\app\trip\ContentRefreshTest.kt',
    'app\src\test\java\com\askway\app\trip\ExecutionRefreshTest.kt',
    'app\src\test\java\com\askway\app\map\MapRouteGeometryTest.kt',
    'app\src\test\java\com\askway\app\map\RouteQualityTest.kt',
    'app\src\test\java\com\askway\app\map\RouteGeometryRefresherTest.kt',
    'app\src\test\java\com\askway\app\map\SharedRouteContractTest.kt',
    'app\src\test\java\com\askway\app\map\MapLoadGateTest.kt',
    'app\src\test\java\com\askway\app\map\MapSceneGeometryTest.kt',
    'app\src\test\java\com\askway\app\trip\ReliabilityTest.kt',
    'app\src\test\java\com\askway\app\trip\JourneyGroupingTest.kt',
    'app\src\test\java\com\askway\app\planning\PlanningRepositoryTest.kt',
    'app\src\test\java\com\askway\app\location\GeoUtilsTest.kt',
    'app\src\test\java\com\askway\app\location\CoordinateTransformTest.kt',
    'app\src\test\java\com\askway\app\guide\TriggerEngineTest.kt',
    'scripts\jvm-tests\AudioPlayerLifecycleTest.kt',
    'scripts\jvm-tests\SessionContinuityTest.kt'
) | ForEach-Object { Join-Path $androidRoot $_ }
$stubSources = @(Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'jvm-tests\stubs') -Filter '*.java' -File -Recurse | Sort-Object FullName | ForEach-Object { $_.FullName })

# All generated files, JVM temporary files and optional compiler caches stay beneath this project.
New-Item -ItemType Directory -Path $testRoot,$tempRoot,$javaUserRoot,$outputRoot,$stubsOutputRoot -Force | Out-Null
$environmentNames = @('TEMP','TMP','JAVA_TOOL_OPTIONS','JDK_JAVA_OPTIONS','_JAVA_OPTIONS')
$priorEnvironment = @{}
foreach ($name in $environmentNames) { $priorEnvironment[$name] = [Environment]::GetEnvironmentVariable($name,'Process') }
$runExitCode = 1
$taskLocationPushed = $false
try {
    # Shared fixtures are discovered by walking up from user.dir. Anchor execution
    # inside Android so callers from the Git/workspace root reach dev/fixtures.
    Push-Location -LiteralPath $androidRoot
    $taskLocationPushed = $true
    $env:TEMP = $tempRoot
    $env:TMP = $tempRoot
    foreach ($name in @('JAVA_TOOL_OPTIONS','JDK_JAVA_OPTIONS','_JAVA_OPTIONS')) { [Environment]::SetEnvironmentVariable($name,$null,'Process') }
    $javacOptions = @($jvmOptions | ForEach-Object { "-J$_" })
    & $javacExecutable @javacOptions --release 17 -encoding UTF-8 -d $stubsOutputRoot @stubSources 2>&1 | Tee-Object -FilePath (Join-Path $testRoot 'stubs-compile.log')
    $runExitCode = $LASTEXITCODE
    if ($runExitCode -eq 0) {
        & $resolvedJava @jvmOptions -cp $compilerClasspath org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-stdlib -no-reflect -jvm-target 17 -classpath $testClasspath -d $outputRoot @sources 2>&1 | Tee-Object -FilePath (Join-Path $testRoot 'compile.log')
        $runExitCode = $LASTEXITCODE
    }
    if ($runExitCode -eq 0) {
        $runtimeClasspath = @($outputRoot,$testClasspath) -join [IO.Path]::PathSeparator
        $routeStopTests = @('com.askway.app.ui.typography.DateTimeInputTest','com.askway.app.ui.typography.TextScalePreferenceTest','com.askway.app.ui.typography.TypographyResourcesTest','com.askway.app.ui.typography.TypographyBindingTest','com.askway.app.ui.typography.TypographyTreeTest','com.askway.app.ui.typography.GlyphFrameTest','com.askway.app.ui.typography.MapLabelLayoutTest','com.askway.app.ui.typography.TypographyRefreshGateTest','com.askway.app.data.TextScaleSessionTest','com.askway.app.trip.RouteStopContractTest','com.askway.app.trip.WaypointModeContractTest','com.askway.app.planning.WaypointSuggestionStateTest','com.askway.app.planning.WaypointSuggestionApiContractTest','com.askway.app.guide.AlongRouteReminderEngineTest','com.askway.app.guide.AlongRouteReminderMotionTest','com.askway.app.guide.AlongRouteReminderSessionTest','com.askway.app.guide.AlongRouteReminderLifecycleTest','com.askway.app.data.AlongRouteReminderPreferenceTest','com.askway.app.trip.RouteStopCacheRoundtripTest','com.askway.app.map.AlongRoutePoiContractTest','com.askway.app.map.AlongRoutePoiStateTest','com.askway.app.map.AlongRoutePoiGeometryTest','com.askway.app.map.RootFirstFrameGateTest','com.askway.app.planning.AlongRouteSelectionTest','com.askway.app.planning.AlongRouteColdHandoffTest','com.askway.app.planning.AlongRoutePlanningContextTest','com.askway.app.trip.AlongRouteCrossEndTest','com.askway.app.trip.VersionOnlineRefreshOperationTest','com.askway.app.trip.SavedTripCacheTest','com.askway.app.map.MapDirectionMarkerTest','com.askway.app.trip.RouteStepInstructionTest')
        $contentHttpTests = @()
        if ($env:ASKWAY_CONTENT_HTTP_BASE) { $contentHttpTests += 'com.askway.app.content.ContentHttpContractTest' }
        & $resolvedJava @jvmOptions -cp $runtimeClasspath org.junit.runner.JUnitCore @contentHttpTests com.askway.app.trip.RouteCountLabelTest com.askway.app.content.ContentDraftRecoveryTest com.askway.app.content.ContentPrivacyContractTest com.askway.app.location.LocationStatusRecoveryTest com.askway.app.trip.RoomTestContextRoutingTest com.askway.app.planning.RouteStopInputControllerTest com.askway.app.map.MapTouchGesturesTest com.askway.app.location.ForegroundExpiryTest com.askway.app.guide.ForegroundGuideIntegrationTest com.askway.app.planning.PointSelectionSharedContractTest com.askway.app.planning.PlaceSearchRepositoryTest com.askway.app.map.MapFollowStateTest com.askway.app.location.ForegroundLocationControllerTest com.askway.app.planning.RouteStopEditStateTest com.askway.app.location.LocationDisplayGateTest @routeStopTests com.askway.app.location.CoordinateTransformTest com.askway.app.location.GeoUtilsTest com.askway.app.guide.TriggerEngineTest com.askway.app.trip.TripRepositoryTest com.askway.app.trip.ContentRefreshTest com.askway.app.trip.ExecutionRefreshTest com.askway.app.map.MapRouteGeometryTest com.askway.app.map.RouteQualityTest com.askway.app.map.RouteGeometryRefresherTest com.askway.app.map.SharedRouteContractTest com.askway.app.map.MapLoadGateTest com.askway.app.map.MapSceneGeometryTest com.askway.app.trip.ReliabilityTest com.askway.app.trip.JourneyGroupingTest com.askway.app.planning.PlanningRepositoryTest com.askway.app.guide.AudioPlayerLifecycleTest com.askway.app.data.SessionContinuityTest 2>&1 | Tee-Object -FilePath (Join-Path $testRoot 'tests.log')
        $runExitCode = $LASTEXITCODE
    }
} finally {
    if ($taskLocationPushed) { Pop-Location }
    foreach ($name in $environmentNames) { [Environment]::SetEnvironmentVariable($name,$priorEnvironment[$name],'Process') }
}
Write-Output "Evidence directory: $testRoot"
exit $runExitCode




