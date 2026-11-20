# Web 上次可信路线匹配：独立只读评审

依requesting-code-review要求作为已分派的独立reviewer，只读检查当前未提交G1/G2/G3工作树；没有使用HEAD源码替代当前基底，没有修改4个生产/测试源、后端395、定位hooks或重跑heavy套件。依据G3 plan4.2/root明确的单个可信previous、scope/geometry/visibility隔离及不得新增历史定位要求。

## 结论

此次4文件微改未发现剩余P1/P2，独立评审通过。规划页使用现有G2位置流，历史页仍sort(null)/无新位置功能；previous只是内存单条routePosition/offset/time，不进AppContext/storage/query或G4。实际设备/物理定位不在本review范围。

## 已核对的逻辑与接线

- `ForegroundPoiTracker`使用JS私有字段，previous getter返回副本；只保留路线leg/segment/offset、global progress和sample time，无native坐标/轨迹历史。geometry数组用WeakMap编号，不持有额外强引用或整条几何字符串。JSON序列化实例为空对象。
- bind包括scope、contextId、geometryRevision、expiresAt、enabled和实际展示的geometry数组身份。scope/context/revision/receipt或geometry变更、hidden/offline/无context/expiry均清previous与同sample decision；null/粗略/过期/不可信几何排序也清。
- 仅有效精确位置、FULL连续道路、唯一且距道路≤100m匹配才调用inspectUnique；self-cross/gap先保守ROUTE_ORDER，previous不替它选择分支。
- previous≤30秒；明显逆行、大前跳、旧sample时间或同sample匹配矛盾返回ROUTE_ORDER，无伪前方米数，不推进trusted记录。重复同fix的分类/详情重渲染只复用同sample decision，sample time不增长；stale输入不重新种入记录。
- `ItineraryPanel`用稳定useRef持有一个tracker，bind与sort消费实际`useRouteGeometry.legs`及原`useForegroundLocation.fix`。当前useRouteGeometry将不可变的显示legs结果useMemo，普通位置/分类渲染不会制造新数组身份；实际修复、新方案或scope变化改变identity并清记录。enable还受planReady/geometry.running/模态悬置/POI编辑/document hidden/location HIDDEN约束。
- `MapView`已有ownLocation hook默认enableLocation=false；规划页提供原parent location时其own hook不激活。历史页没有引入useForegroundLocation或位置props/按钮，MapView默认disabled hook不会建立watch，tracker始终sort(null)且previous空。
- trackers只产生POI本地view，沒有写条件/proof/版本/Room/localStorage/AppContext，没有调用query、相机fit/recenter/follow或讲解/提醒。fetcher与预算链路未动。

## 测试与源审计核对

新增末7case覆盖：大跳/明显逆行不推进trusted、scope/revision/actual geometry/hidden/expiry/null/stale reset、同fix不推进及同time矛盾、self-cross/gap不选分支、实际生产tracker/hooks/client透明观察的规划watch1/同fix分类HTTP不增、历史无位置flow。测试注入的是native API边界，并实际调用生产hook/client/class，没有替换最终tracker结果。

已读取`verification/web-final-7/run.json`：274/274（旧231+当前G3 43），failedChecks0、typecheckExit0，9个实际源test runner；tracker首红见web-progress-red-1。该执行由Web代理完成，本评审只核对源/证据，没有重跑heavy。

现场计算4文件SHA，与web-final-7/source-audit一致：

- along-route-state.ts：`74f25cbb97bc40c7a9ffe90c211a64e141458d9bba2f707567657934aba15bb1`
- ItineraryPanel.tsx：`1d4f303a02f06d01c8d3a19d5f89cf249c13f6381f00f166163cc6b03093dd75`
- TripsPage.tsx：`ce7d64c4ff02ea214531754b8b2a05d87ed0d5cb656b811c7a8b801a5b17c551`
- along-route-pois.cjs：`4722807b9520f57f603dbdf7ce987c0cab763df1a0f2ee1471a7fb6e4c91038d`

这验证当前代码与主机接线/逻辑范围；不将受控native位置/renderer harness称物理GPS或完整真实SDK行为。已有真实Web SDK与浏览器回归另记各自实际证据，不无差别重复。
