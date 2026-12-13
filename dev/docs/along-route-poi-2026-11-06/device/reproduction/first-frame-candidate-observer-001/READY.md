# First-frame candidate control-plane observer: prepared, not device executed

Candidate host APK is47,365,338 bytes/SHAfd955dbe08acc5e214f26837641508591025b9add3bcf4accd94daabbbc25a69. The device remains09a83; fd installation permission is pending. This preparation made no ADB call, install, app launch/stop, host input/tab or device connection. Existing09/f05 images/source/failed helpers remain preserved.

FirstFrameProbe current classes-003 observes exact root control classes/method descriptors. Field white list is source-frozen and hostDEX checked: RootFrameState.generation/availability/evidence; Latch.state; Observer.window/decor/latch/closed; Gate.state/root/requested/attempted/attemptGeneration/attached/foreground/shown/focused; Host.firstFrame/frameSource/online/resumed/consent; Main.rootFrames; SDK mapView/aMap/scene references only. Natural client focus comes from inheritedHost.mAttachInfo.mHasWindowFocus. Enum values are ordinal primitives with frozen source mappings. Owner/current/initialize closures, SDK saved state/status, pendingSdkState, Spot/routeStop/name/coord/route/proof/context/vendor data are denied. No target method, forcedraw/splash removal/renderMode setter/heap search is used.

Exact descriptors include attachOnline()Z, evaluate()V, observerstart/armAttached/close()V, latchcomplete(J,RootFrameSignal)Z, MainonCreate(Bundle)V and SDKinit(Z,Bundle)Z. Inherited/unknown methods are not relabeled as declaredMain methods. Methodentry/exit and prepared classes are metadata only. Observe events after automatic event-thread resume; read60ms/watchdog70ms, with partials explicitly retained and safe JSONL CREATE_NEW. SDKinit count is entry occurrences even when its field projection is partial; partial data never becomes zero SDK.

Ordering detail: RootFrameLatch.complete synchronously publishes state and calls subscribers, so SDK initialization can occur before complete'smethodexit. Do not use that exit timestamp as the native-commit ordering boundary. Instead, attachOnline entry reads already accepted renderer/window evidence from the actual Observer/Latch, rootgeneration/windowidentity, gatefocus and realclientfocus whileSDKonline is still null; correlate this with the subsequent observedSDKinit entry for the samehost. LAYOUT/UI_POST/SDK_LOADED signal ordinals2/3/4 are never rootcommit proof; only0RENDERER_COMMIT/1WINDOW_RENDERED withSUPPORTED availability1 qualify.

Late attachment may miss initialSDKinit/attachOnline. Existing latched state is useful metadata but doesnot establish observedinitcount1 or reconstruct missing chronology. That situation must remainORDER_UNPROVEN/INCOMPLETE. To capture a fullnewroot sequence, Root must separately specify an approved normalActivity lifecycle experiment after helperattachment; do not setglobalwait-for-debugger, injectDex/agents, force redraw or autonomously addlaunchflags. Initial normalMAIN+LAUNCHER+NEW_TASK entry and later scoped experiments must remain separate. No extra lifecycle mutation is included here.

Acceptance entry uses external actualWM/UI snapshot fields uiHierarchy, drawState, surfaceShown, clientFocus, sdkAvailable, and gateAttempted. SDKavailability must be established by observedsuccessfulattach and actualSDK/window evidence, not by callingprivateSDK methods. Evaluator consumes only safeMetadataJSON:

- Rootnative evidence+focus before one observedSDKinit and actualhealthycontent/window after =>ENTRY_SUBSET_PASS, notfullG3/T7.
- NoSDKavailable with gateAttempted=false while rootstillDRAW_PENDING =>NO_SDK_ROOT_STILL_PENDING: hypothesis notconfirmed.
- Rootvisible withSDKdeferred =>ROOT_VISIBLE_SDK_DEFERRED, noSDK acceptance claim.
- SDKadded thenUI/windowblocked =>BLOCKED_AFTER_SDK, never success.
- Missing/late/partialSDK or evidence =>ORDER_UNPROVEN/INCOMPLETE; observedmultipleinit =>MULTIPLE_SDK_INIT.

Actual local checks: compilerexit0,15JDIfield-boundary/safevalue checks pass,14event/negative-hypothesis evaluator tests pass. A validCLI preparation invocation returnedstartup guardexit2 because the specific newpayload authorization record is absent; no socket/log was opened. The first missing-module red test is retained as preparation-only, not a runtime regression. SourceSHAProbe02afb121641456e42882a4cddf814b9a877950ac9fef9086dcc3dc5eaac5a997; evaluator209319f00398d3f2973db6211c5863796c85d9e252ba839647ef174601d325fd. control-dex-001 covers6exactcontrolclasses/24fields/7methods with all existingdexdumpCLI exits0 and no rawdump written. Allcompilation/cache/temp staysworkspace, JDK/SDK/Node readonly, UsePerfData/Nodecompilecache disabled.

After Root obtains explicitfdpermission, writes its actual trustedauthorization-firstframe-fd955-001.json, installs/verifies the exactfdhash, verifiesnewPID and replacesonlythe dedicated65072forward:

```powershell
& 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe' '-XX:-UsePerfData' '-Djava.io.tmpdir=D:\AAA大三上\软件工程\.agent_tmp\askway-g3\device\first-frame-candidate-observer-001' '--add-modules' 'jdk.jdi' '-cp' 'D:\AAA大三上\软件工程\.agent_tmp\askway-g3\device\first-frame-candidate-observer-001\classes-003' FirstFrameProbe --log events-candidate-001.jsonl
```

stdin phase safe_label/quit, automatic30s maximum. Snapshot/event capture actualRoot/window associations andSDK onlyinit1; keep noSDK-root-pending andpostSDK-blocking counterexamples. Do not score filtered/partial/eventsfromotherphases as this normalentry window.

No current device mapping query was made during this preparation. HostOSreadonly inspection foundADB PID4120 listening65071/65072. Last verified device mapping isreverse[] andforward65072→jdwp3573 from09 phase. Those are preserved; a futureapprovedpayload requires a freshPID/mapping verification. LiveADB is notSDK evidence.
