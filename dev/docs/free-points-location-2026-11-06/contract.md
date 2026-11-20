# G2 自由选点与前台定位契约

本阶段执行已批准的 G2 指南第3节，继承 [G1 contract](../route-stops-2026-11-05/contract.md)。Android仍为0.4.2/7/com.askway.app，MANUAL为唯一可用模式。

- 编辑会话绑定服务器、账号、prefId与session，按稳定stopId选择目标。替换保留身份、角色、停留和备注；移动仅改变途经顺序；端点固定，中间0–5个。
- 地图、搜索、位置首先产生内存候选；显式确认后填局部草稿；应用一次提交整组routeStops，沿原条件更新/方案失效/重试/保存链路。取消不写条件，失败留稿，旧proof在应用变更后失效。
- 取得来源为LIBRARY（真实库内身份）、POI_SEARCH、MAP_PICK、MY_LOCATION、USER_TEXT。库外没有attractionId，verified=false。只投影G1白名单用户事实；供应商id/address/tel/rating/openTime/raw响应、连续位置和地图几何不进入条件、Room、日志或Git。
- 地图/搜索/库内坐标为GCJ02，系统/浏览器WGS84仅在入口转换一次。未解析/缺失坐标不能补零，显式合法(0,0)可用。手改坐标转USER_TEXT，库内手改名称沿G1降级规则。
- POST /api/map/poi保留认证、校验、缓存、限流，兼容total/items并附ONLINE/LOCAL/DEGRADED及reasonCode。300ms防抖、中文composition保护、取消和scope/prefId/session/stopId/sequence校验共同阻止迟到响应。
- 定位展示：有限坐标、正精度、单调且非未来采样、年龄≤30秒；允许粗略蓝点/米制精度圈。精确设点还需≤50米，Android需精确权限。旧LocationFixGate继续保护自动讲解。
- 浏览器原生position.timestamp先独立检查重复/倒序，再转换和映射单调时间。Android静默超过30秒主动使展示/跟随和讲解观察失效；恢复位置仅恢复定位拥有的提示，保留搜索/应用错误。
- 按需权限和地图隐私同意分别处理。只在可见前台订阅现有3秒流；隐藏、后台、注销、销毁停订阅，迟到回调失效。地图定位按钮不启动讲解。
- 地图实例、路线、候选、位置分层更新。定位/候选不重建实例或重画路线、不反复fitView。跟随默认关；回中一次；用户拖动/缩放/旋转、看全程和地图选点退出跟随；程序相机动作不误退出。
- Web设点弹窗可见时暂停被遮挡的底图定位，最大活跃watch为1；关闭后底图需用户显式再次定位，跟随保持关。应用结果不确定后重读只有确实成功才显示成功，读取失败保持草稿。

真实SDK/定位、受控注入、生产逻辑自动化、真实Room磁盘和手机跨端分别记录。T0–T7及G2-01–12全部有合适证据后才可判整个Goal完成。G3沿途POI、AUTO/MIXED、轻提醒、全局字号不在本阶段。

续接真实AMap Web SDK8组仅关闭对应Web SDK测试范围：官方地图/覆盖物、实际鼠标取点/手势与生产UI已验证，浏览器位置来自合成fixture，触屏长按采用受控PointerEvent，有效样本间覆盖物身份另标注回调注入。其结果不替代Android实际SDK、物理GPS/触摸、全断网和真实手机权限矩阵；原受控23组与新增8组分别计数。
