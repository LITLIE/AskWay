# continuation013 原始证据独立视觉复核 002

已逐张通过 `tools.view_image` 实际打开本次指定的9张原始 `screen.png`，没有合成、重绘或生成替代提示图。9张PNG头部尺寸均为1080×1920。报告独占当前002目录，旧001与来源文件保持原样；未控制设备/ADB/JDI/浏览器，未运行产品测试或构建，未改源码或主文档，未创建工作区外文件。

实际读取旧001发现它已写出第二批报告与 `batch002.json`，状态为 `SECOND_BATCH_REVIEWED_AWAITING_FIRST_ACTUAL_REMINDER_CAPTURE`。本次把指定9张独立重新打开并作自己的记录，保留初批7张既有reviewed状态、8个初批目录行（password-input只有动作result、无PNG）；没有把9张再加成新的唯一图像。累计有reviewed状态的唯一原PNG为16张，本次实际打开9张，初批7张本次未重开。

来源审计共54个文件：9帧的27个PNG/SafeUI/result、2组native的4个views/run、初批20个来源、旧001的3个报告文件，两次SHA与字节数检查全部一致；初批实际来源SHA与旧初批result的记录全部匹配。逐帧完整PNG、SafeUI、result SHA、native与旧报告SHA见[result.json](result.json)。PNG在实际打开前已先算SHA；native文件另作重复读取/校核。capture result中的passed表示采集动作结果，不等于视觉验收。

9帧result均明确displayId2、physicalDisplayId4619827767814508545，末次raw screencap均指定相同physical id，raw命令退出码全部0。没有沿用其它display身份。帧对应的LARGE/SMALL/system fontScale2/深色由Root本轮声明，两组native确有相关时点实际配置，但不是9帧每一张截图的同时配置快照。

| 本次逐张实际打开的原帧 | 可确认的显示 | 当前视口边界与证据限制 |
| --- | --- | --- |
| continuation013-reminder-field-001 | 现场游览标题、当前游览标签、旅行日期与长旅行名称自然换行；固定播放器标题与播放、停止操作完整。 | 纯锚点路线说明正文后段止于播放器上缘；当前滚动视口未呈现全文，不能推定永久不可达。 |
| continuation013-a6-enable-location-001 | 关闭位置预览、回中一次、开启跟随三项操作完整纵排；SDK底图与应用地图图形可见；固定播放器完整。 | 上方定位说明在toolbar边界局部裁切；地图顶部编号只局部可见。地图字形与图形叠放属于此真实原帧的显示，截图不证明GPS、缓存行为或实际提醒触发。 |
| continuation013-a6-slot-scroll-001 | 此景点暂无讲解文本说明自然换三行，句号完整；展开讲解全文操作与固定播放器两项操作完整。 | 本站讲解标题在toolbar边界顶部裁切；定位预览说明后段止于播放器上缘，全文未覆盖。 |
| continuation013-a6-slot-scroll-002 | 通用提醒末段和关闭提示、查看详情各自然两行完整；两项导航到终点按钮完整单行；固定播放器完整。 | 通用提醒正文前半段位于toolbar上方，下方本站讲解标题只露上部；本帧不能代表整个提醒正文捕获。 |
| continuation013-a6-slot-ready-001 | 通用提醒正文接近可靠前方的沿途地点时提供轻提醒，可查看沿途列表。完整四行；关闭提示和查看详情各自然两行完整；固定播放器完整。 | 下方导航主按钮仅当前可见123px高，字形下沿被播放器边界遮到；scroll-002中该按钮完整可见，不推定永久不可达。 |
| continuation013-a6-small-slot-check-001 | 关闭提示、查看详情各完整单行；两项导航到终点、本站讲解标题及无文本说明完整；固定播放器完整。 | 通用提醒正文在toolbar下只有50px高的末段可见，原PNG确有顶部裁切。本帧全slot捕获条件失败，不能通过完整提醒文本；该捕获条件失败不证明产品永久不可达。 |
| continuation013-a6-return-root-001 | 当前修订4安排保存与可恢复说明、继续游览操作完整；修订3标签与日期完整；三项主导航清楚。 | 修订4旅行卡前半段位于toolbar上方；修订3卡下半段止于nav滚动边界，完整行程事实与卡尾仍未覆盖。 |
| continuation013-a6-account-off-001 | 密码提示与眼睛图标、更新登录自然两行、注册、退出当前账号完整；旅行资料说明自然换行并含尾部句号。 | 密码字段顶部边界在toolbar处，帐号未显示；查看已保存行程按钮只有17px上段在nav边界露出；下方设置与服务尾段本帧未显示。 |
| continuation013-a6-reminders-off-after-001 | 沿途轻提醒为关态；前台定位、每次游览最多6条、无语音与可随时关闭说明完整四行；帮助与反馈、服务地址右尾、修改服务地址按钮和卡片底部完整可见。 | 字号预览123.45顶部与字号选项位于toolbar上方；本帧只补SMALL/system2/dark组合服务与提醒可见尾段。 |

没有新增确认的永久可见文字截断、异常省略或文字重叠结论。对toolbar、nav和固定播放器处的局部滚动边界裁切已逐帧记录，不能直接推断永久不可达；自然换行并保留完整文字没有当成截断。

## 两组真实native配置及服务尾段

`continuation013-native-before-a6-001` 的views/run实际记录API32、PID3544、display2、LARGE、fontScale2、uiMode33、density3/densityDpi480；run绑定APK SHA `3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d`。run时间00:08:26.137Z–00:08:31.650Z。40个shown文字节点（BODY36/TITLE4）textSizePx均等于resourcePx，ellipsis均0。shown字段表示原生状态，不能据此把所有40项写为当前视口完整可见。

`continuation013-settings-native-off-001` 实际记录相同API/PID/display/APK、SMALL、fontScale2、uiMode33、density3/480。31个shown文字节点为BODY22、TITLE7、EMPHASIS1、SECONDARY1，textSizePx均等于resourcePx，ellipsis均0；不能写成31项全部正文。它与off-after为相关时点配对：截图末次screencap结束00:18:52.760Z，native开始00:18:52.813Z，间隔53ms，native结束00:18:58.178Z。display与关键节点坐标一致；不能冒称截图与native是同瞬时View快照，也不能把这份配置外推为每帧同时取证。

off-after原PNG确实完整显示关态提醒全文、帮助与反馈、服务地址右尾、修改服务地址按钮及卡片底部。native原生switch为272×48dp；btn_feedback、tv_server、btn_server均296×48dp，enabled/clickable=true，visibleWidth/Height等于完整View宽高。btn_server实际屏幕矩形为(96,1511)→(984,1655)px，scroll/fragment父可用范围y184→1668px，测量时该按钮View没有可见祖先裁剪，反馈/地址/修改行的可见区域没有重叠。

btn_server正文textSizePx78=resourcePx，rawDimension13/rawUnit2，1行/ellipsis0，maxLineWidth477px小于contentWidth816px；服务地址1行/ellipsis0，maxLineWidth843.50464px小于contentWidth888px。这些数值来自真实native View布局及平台global-visible矩形与物理View边界相交后的几何，不是从PNG或SafeUI bounds替代测量。

可以关闭 **SMALL/system fontScale2/深色这一组合的服务与提醒可见尾段，以及相邻native测量的点击View完整可见尺寸限定项**。文件没有hitRect/getHitRect/touchDelegate/clipChildren字段，不能声称已经独立测到真正getHitRect、有效TouchDelegate、输入派发区域或全T5触摸验收；SafeUI屏幕bounds也不当作hitRect。

## 尚未关闭的范围

LARGE slot-ready的通用提醒完整四行及关闭/详情操作已由原PNG确认，两个操作自然两行。SMALL slot-check提醒正文SafeUI bounds为[132,184][948,234]，只有50px可见；原PNG相同位置只显示被toolbar截到的末段。**本次完整SMALL槽位文字捕获条件失败，完整文本仍未通过；该失败不是永久不可达或产品失败结论。**

当前完整可见的槽位正文是“接近可靠前方的沿途地点时提供轻提醒，可查看沿途列表。”通用说明，不能替代首次实际park1提醒。本次未获提供实际park1提示原PNG，仍为NOT REVIEWED，没有生成或伪造图像补证。

`fullT5Accepted=false`、`fullA7Accepted=false`、`fullReachAccepted=false`，实际首次A6提示视觉验收也为false。还缺完整SMALL槽位实际可见文本、首次实际提醒原帧及完整触摸/输入区域等覆盖，相关时点native配置不替代每帧同时身份配置证明。上述单组合尾段关闭不等于完整T5/A7/reach或A1–A8验收。像素对比度未测。

002到此完成本批独立审阅。只有Root明确给出新增真实原帧时再补；不后台轮询，不改旧001。

