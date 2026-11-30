# 路线点计数修复

触发：App将海湾三处地点作为结构化路线点保存V3，额外activities为空。Web原摘要只读spotCount，因此列表和详情写成“0个景点”。

修复：历史卡片使用各版本自己的confirmedPrefSnapshot.routeStops；详情使用读取到的routeStops；规划及在线摘要由父组件传入实际路线点。有结构点时显示“N个路线点 · M项额外游览”，避免把两种数据相加；旧版无结构路线点保持原景点统计。未改后端、条件、保存或账号逻辑。

验证：route-count 6/6，已有UI 35/35、route-stops 46/46、typography-layout 7/7；TypeScript类型检查与Vite build通过。浏览器真实登录合成userA只读打开App V3，列表与详情均显示3个路线点、0项额外游览；三点顺序及20/40/30分钟停留、2026-12-02/09:15/2人/预算200保持。截图和去凭据结果在cross-end/web-app-v3-count-fixed.png及web-read-app-v3-count-fixed.json。

新Web bundle：index-BbiPNeyg.js。Windows将此Web重新打包；此前83e9344e…安装/升级/卸载的证据只能对应此前包。新包未重新安装，不再表述为“仅README变化”。
