# 候选012四站真实状态独立审计

已采核心 PASS：35项检查，0项失败。只读取同PID27678、同一liveJDI会话state012-populated-core-002的before/small/standard/large/same-value五帧，不操作设备。

实际API32范围、系统fontScale2.0、深色uiMode33、显示6、epoch2；三档LARGE→SMALL→STANDARD→LARGE→LARGE均与样本metadata和完整串行ack一致。当前APK47,946,022字节/SHA 3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d与样本、run、producer绑定一致。全部producer源/类当前字节匹配，已完成核心/源/类输入前后SHA一致；正在进行后续业务的backend计数/ledger单独登记读前读后SHA。

实际4个解包后的SDK站点Marker、4个MapScene基础句柄、3个Polyline；Activity/Fragment/MapView/AMap/scene、route/scene有序事实摘要、相机目标/zoom/tilt/bearing、following、POI选择摘要、已采白名单业务状态、输入文本/光标均按非tier数据严格比较。任何差异均保存在result.json，不以空值掩盖未执行场景。

**覆盖缺口：scroll未采集。** inputs只有EditText文本/选区/对象路径，没有scrollX/scrollY或Recycler位置，所以requestedFullComparisonComplete=false，不能关闭滚动保持。当前POI/route-marker为空、无选择、音频IDLE/NONE、提醒0；Planning的plan/preview/undo/review为空。它们只证明当前真实弱状态未改变，不能证明忙音频、已选POI、已有提醒/六条预算或比较采用场景。fullG504Accepted/fullG506Accepted均false。

- This file audit read five actual core snapshots and one completed live-JDWP session; auditor performed no device or JDI action.
- State004 has no scrollX/scrollY or Recycler position records. Scroll preservation was not collected and cannot be accepted from this run.
- The meaningful positive map scope is four SDK stations, four scene handles and three polylines. POI markers/route-marker list are empty, selectedPoi/currentSpot absent, audio IDLE/NONE, progress/reminders empty; no populated selection, playing audio, reminder history or six-item quota behavior was exercised.
- Planning state has a real draft but plan/preview/undo/review absence; this is not preservation of an existing active comparison/adoption/save preview.
- The state probe does not measure applied Marker icon/bitmap, hidden SDK map refresh, native renderer/SDK point geometry, network budget/context query absence, hitRect, real GPS/touch/API34+ or actual IME.
- Object IDs are compared only within this same PID/JDWP session. Tier fields alone are allowed to change; any other measured state difference is retained as a failed check.
- Actual same-value preference XML bytes are identical; file-age uses device date minus device mtime only. Host acknowledgement clocks are not used to assert no write because their device offset is unresolved.
- Backend has no independent before-file. Exact host-time [first,last] core interval has zero HTTP entries;32 entries precede it and later root seven-station requests follow it. Historical69/6/32 totals are parent-referenced tool evidence; current later totals cannot be treated as a font regression.
- No screenshot was generated or visually reviewed by this file audit; actual A7 matrix and keyboard/scroll/POI/audio/reminder evidence remain separate.


首版001失败来自把后续live计数仍要求32；已保留原证据。corrected-002限定实际核心区间14:16:35.679Z→14:27:47.817Z，区间内HTTP0，前32，后的合法业务请求另列。mtime只比较同设备date/mtime，不与hostACK交叉作无写断言。同值XML两份672字节/SHA ef105602…f74a完全相同；仅据此确认存储字节不变，未测persist调用次数。
