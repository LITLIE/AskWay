# 005大字号停留范围提示定向复验

日期：2026-11-30，香港时间。设备为既有MuMu Android12/API32。主代理执行安装和界面操作，本报告作者只读原图、XML与配置记录，没有设备动作。

## 身份和范围

005 debug：`3d81a8dde56c791f3d4010bb7a7bc6551b1c9392e3f76c05cfc945ee077fcb23`，com.askway.app 0.5.0/code8。current-candidate.json记录覆盖安装Success及pm path/设备sha256sum一致。

相对004，仅DiscoverFragment.kt三处展示变化：短hint“停留分钟”，输入框下可换行完整范围“0–1440分钟，0表示仅经过”，顶部删去重复零停留说明。数据校验和业务逻辑不变。

本次只关闭c25/c26暴露的长浮动hint截断小缺陷，不声称005重跑004的生成/保存/跨端/社区/离线音频全链。主机504标准与524专项测试保留004执行身份；005另有双variant编译、验签、45XML检查。

## 独立目视与结构核对

- d12原始1080×1920截图中“停留分钟”完整，数值20完整。“0–1440分钟，0表示仅经过”分两行显示完整，没有省略号、截字或与输入值重叠。
- “向后移动”“移除地点”以及固定对话框“取消”“继续核对草稿”均可见，深色灰底上亮蓝动作文字清晰。画面底部露出的下一地点标题属于可滚动内容，不将截取的当前视口误称完整列表同时可见。
- d12 XML对应TextView包含完整范围文本，bounds为[171,730][909,956]；输入20及取消/继续按钮均有独立可见bounds。
- 005-large-test-settings.json实读系统fontScale=2.0、night=yes，并记录点击“大”；d14 XML进一步显示text_scale_large checked=true，验证实际应用字号选择。

**结论：005在这台API32设备的系统2.0＋应用大字号＋深色目标预览场景下，停留短hint及完整范围说明通过定向复验。**

![005系统2.0应用大字号下完整范围与操作](d12-005-range-readable-screen.png)

## 取消与偏好恢复

主代理点击取消退出，未采用预览。这里只记录正常取消动作，不把本次未重跑的条件全字段对比补写为新断言。

005-final-restoration.json读回：系统fontScale1.0、autoRotation1、userRotation0、nightyes、WiFi1、1080×1920；App SYSTEM/STANDARD。d15原图与XML显示“标准”选中。仍保留合成userA及3份缓存修订，不声称回到旧账号。未关闭/重启VM，未新增备份。

![005恢复为标准字号](d15-005-restored-screen.png)

本次重新生成的 `/data/local/tmp/askway-product-ui.xml` 已由主代理rm后ls验证不存在；此事实来自主代理终端完成说明，见cleanup-attestation.json，本独立审阅未调用设备再次确认。此前测试图片清理事实仍以c段final-device-cleanup.json为准。

证据仅复制3张原PNG、3份相应UI XML和3份不含凭据的身份/配置JSON，完整d01–d15仍保留工作区。证据哈希见evidence-manifest.json。物理触屏/GPS、其他手机、API33单色、release设备安装等未覆盖范围不变。
