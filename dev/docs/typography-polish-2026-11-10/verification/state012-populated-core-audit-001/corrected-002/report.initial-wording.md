# 候选012四站真实状态独立审计

已采核心 PASS：35项检查，0项失败。只读取同PID27678、同一liveJDI会话state012-populated-core-002的before/small/standard/large/same-value五帧，不操作设备。

实际API32范围、系统fontScale2.0、深色uiMode33、显示6、epoch2；三档LARGE→SMALL→STANDARD→LARGE→LARGE均与样本metadata和完整串行ack一致。当前APK47,946,022字节/SHA 3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d与样本、run、producer绑定一致。全部producer源/类当前字节匹配，全部审计输入前后SHA一致。

实际4个解包后的SDK站点Marker、4个MapScene基础句柄、3个Polyline；Activity/Fragment/MapView/AMap/scene、route/scene有序事实摘要、相机目标/zoom/tilt/bearing、following、POI选择摘要、已采白名单业务状态、输入文本/光标均按非tier数据严格比较。任何差异均保存在result.json，不以空值掩盖未执行场景。

**覆盖缺口：scroll未采集。** inputs只有EditText文本/选区/对象路径，没有scrollX/scrollY或Recycler位置，所以requestedFullComparisonComplete=false，不能关闭滚动保持。当前POI/route-marker为空、无选择、音频IDLE/NONE、提醒0；Planning的plan/preview/undo/review为空。它们只证明当前真实弱状态未改变，不能证明忙音频、已选POI、已有提醒/六条预算或比较采用场景。fullG504Accepted/fullG506Accepted均false。

- This file audit read five actual core snapshots and one completed live-JDWP session; auditor performed no device or JDI action.
- State004 has no scrollX/scrollY or Recycler position records. Scroll preservation was not collected and cannot be accepted from this run.
- The meaningful positive map scope is four SDK stations, four scene handles and three polylines. POI markers/route-marker list are empty, selectedPoi/currentSpot absent, audio IDLE/NONE, progress/reminders empty; no populated selection, playing audio, reminder history or six-item quota behavior was exercised.
- Planning state has a real draft but plan/preview/undo/review absence; this is not preservation of an existing active comparison/adoption/save preview.
- The state probe does not measure applied Marker icon/bitmap, hidden SDK map refresh, native renderer/SDK point geometry, network budget/context query absence, hitRect, real GPS/touch/API34+ or actual IME.
- Object IDs are compared only within this same PID/JDWP session. Tier fields alone are allowed to change; any other measured state difference is retained as a failed check.
- Actual same-value preference XML bytes are identical; file-age uses device date minus device mtime only. Host acknowledgement clocks are not used to assert no write because their device offset is unresolved.
- Backend counts have no independent before-file. Current complete host-time HTTP ledger has no entry after the first sample acknowledgement and current route69/around6/incoming32 agree with parent-referenced historical tool output, which remains weaker than an independently bound before snapshot.
- No screenshot was generated or visually reviewed by this file audit; actual A7 matrix and keyboard/scroll/POI/audio/reminder evidence remain separate.
