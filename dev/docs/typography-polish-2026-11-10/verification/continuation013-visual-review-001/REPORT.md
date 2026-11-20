# continuation013 原图独立视觉审阅（初批）

状态：已审稳定初批，等待Root通知后续提醒等新帧。仅审Root本轮 continuation013 证据，未控制设备/浏览器、未运行产品测试或构建，未修改主文档。

8目录中7个有原PNG，全部已逐张通过tools.view_image实际打开；password-input仅result.json，不计读图。5个ui-safe、8个result与7原PNG合计20个来源读前读后SHA全部相同，逐帧SHA/时间/raw链/display身份详见result.json。capture的passed只表示Root采集动作结果，不作为视觉通过。

Root声明当前012SHA、LARGE、系统fontScale2、深色。现有单帧result不记录实际APK/Resources tier/fontScale/uiMode/density，本审阅将其标NOT VERIFIED，等待本轮已有身份/配置证据链接。7帧raw末次screencap均指定physicalDisplayId4619827767814508545；5帧显式physical id及displayId2一致，password-reach/login-submit由raw screencap推取physical id，仍明确缺ui-safe。不得沿用旧display6。

| 原帧 | 本次实际打开后可确认 | 未显示/仍缺 |
| --- | --- | --- |
| continuation013-cold-launch-001 | 问途标题、首次规划标题/说明完整自然换行；旅行想法输入、禁用发送、三导航完整。 | 海边示例按钮仅上段可见，ui-safe bounds=[96,1254][984,1340]可见高86px；未演示向下滚动，不能判永久不可达。 |
| continuation013-account-nav-001 | 我的标题、问候与长合成账号自然换两行、账号连接说明、旅行账号与帐号输入完整当前段；不输出账号字面值。 | 当前视口到帐号字段；密码/登录/资料后段/设置/服务/提醒均未显示。 |
| continuation013-password-reach-001 | 密码hint/眼睛图标、更新登录(自然2行)、注册、退出账号均完整；旅行资料标题与本机保存首行完整。 | 帐号字段上边界在toolbar下滚动裁切，帐号长值只当前水平段；旅行资料后段/设置/提醒/服务尾段未显示。 |
| continuation013-password-input-001 | 无原PNG，只有动作记录，不作视觉证据。 | 只有result.json，无screen.png或ui-safe；仅动作原记录，不计视觉审阅。 |
| continuation013-login-keyboard-back-001 | 聚焦密码标签、遮蔽点与光标/眼睛图标完整；更新登录2行、注册/退出和旅行资料首行完整。 | 遮蔽密码不复述或推测内容；帐号上边/资料后段与设置服务提醒尾段未覆盖；无真实IME窗口。 |
| continuation013-login-submit-001 | 提交后密码当前空白、光标/密码浮动hint清楚；更新登录2行、注册/退出完整，无新增重叠。 | 无本帧ui-safe；截图不证明业务登录成功、busy禁用/重复点击保护；底部资料后段仍未显示。 |
| continuation013-login-after-001 | 我的主壳、密码hint/光标与登录注册退出操作、旅行资料首行可见；没有新增可见字形裁切或重叠。 | ui-safe与keyboard-back帧同SHA但PNG不同；只引用各自原PNG。不能由API200写作视觉业务完成。设置/提醒/服务尾段未显示。 |
| continuation013-trips-001 | 我的行程标题、主标题2行、更新保留说明2行、去规划/刷新两操作、正在游览·修订4完整，无省略号/重叠。 | 当前旅行卡下方标题仅上段在scroll/nav边界露出；版本名称/全文/日期金额/卡尾操作及其它行程需实际滚动后补证。 |

7原图中没有发现新增确认的可见文字重叠、异常省略或关键字形永久截断；视口边缘的局部裁切单独记录。更新登录自然换2行且保留完整文字、注册/退出操作完整，不能把换行当截断。登录API/后端读取成功不作为本报告视觉结论。密码始终只记录遮蔽状态，不输出凭据内容。

尺寸/行宽限制：ui-safe是可访问节点的屏幕bounds，不能证明原生textSize、maxLineWidth、真正hitRect或祖先裁剪，也没有本帧density把px可靠换dp。cold示例按钮目前可见高86px；这是一处需要native测量/滚动复验的具体缺口，未据此判48dp违规或永久不可达。账号单行字段只显示当前水平片段；trips卡片下方仍在滚动边界，设置/提醒/服务尾段未出现。当前初批不能关闭完整T5/A7/reach、真实IME或完整A1–A8。

后续只在Root明确通知新增稳定continuation013帧时继续，逐张实际打开并保留源SHA/真实配置/raw/display绑定，不后台轮询目录。


## 第二批：现场/提醒槽/SMALL设置尾部

2026-11-13 00:25:54 UTC：Root明确通知的9张新增稳定原PNG全部逐张实际打开；27个capture文件及2组native的4文件合计31源SHA读前后无变化。旧初批7张未重读或重复计数。累计16张实际原PNG，1个password-input目录仅动作result。逐帧SHA/raw/display、两组真实配置及native服务节点细节见[batch002.json](batch002.json)。

| 原帧 | 实际可见 | 局部边界/未证明 |
| --- | --- | --- |
| continuation013-reminder-field-001 | 现场游览主壳、当前游览、旅行日期与长名称自然换行；固定播放器标题和播放/停止完整。 | 纯锚点说明正文后段在播放器上缘截于当前滚动视口；不是永久不可达；尚非实际首次提醒。 |
| continuation013-a6-enable-location-001 | 关闭位置预览/回中一次/开启跟随完整纵排；实际SDK底图和应用图形可见；固定播放器完整。 | 上方定位说明、地图顶部编号局部止于当前视口边界；没有由截图证明地图字形/cache或GPS；不能当实际提醒触发。 |
| continuation013-a6-slot-scroll-001 | 本地点无讲解说明自然换3行且句号完整、展开讲解全文操作完整；播放器两操作完整。 | 本地位置预览说明下段止于播放器上缘，继续滚动全文仍缺。 |
| continuation013-a6-slot-scroll-002 | generic提醒末段与关闭提示/查看详情各完整2行，两项导航到终点操作完整单行；播放器完整。 | generic提醒前半段在toolbar上方，后续本站讲解标题仅上部；此帧不构成全slot正文捕获。 |
| continuation013-a6-slot-ready-001 | generic提醒正文“接近可靠前方的沿途地点时提供轻提醒，可查看沿途列表。”完整4行；关闭提示/查看详情各2行字形完整；播放器完整。 | 下方导航主操作仅当前可见123px高，底部被播放器边界裁切；scroll002同按钮曾完整可见，不推定永久不可达。 |
| continuation013-a6-small-slot-check-001 | 关闭提示/查看详情完整各1行、两导航操作完整、本站讲解标题与无文本说明完整；播放器完整。 | 切SMALL后的generic提醒正文仅约50px顶部可见末段；全slot捕获条件失败，不能据此通过全slot文字，不是产品永久不可达或产品失败。 |
| continuation013-a6-return-root-001 | 修订4安排保存/可恢复说明与继续游览完整；修订3标签与日期完整；三导航清楚。 | 当前修订4卡前半段在toolbar上边界，旧修订3下半卡仍在nav滚动边界，未证明完整行程事实。 |
| continuation013-a6-account-off-001 | 密码提示/眼睛图标、更新登录自然2行、注册/退出、旅行资料完整说明均可读。 | 帐号/密码上边与保存行程按钮底端只当前视口部分，保存按钮ui-safe可见17px高；尚未显示下方设置/服务/提醒。 |
| continuation013-a6-reminders-off-after-001 | 沿途轻提醒为关态；前台定位/每次最多6条/无语音/可随时关闭说明完整4行；帮助/服务地址包括右尾及修改服务地址按钮、卡片底部完整可见。 | 预览123.45上段与应用字号选项在toolbar上方未覆盖；只关闭此SMALL/system2/dark组合的服务/提醒尾部可见缺口。 |

真实配置限定：native-before-a6-001实际API32、PID3544、display2、LARGE、fontScale2、uiMode33、density3/480，run绑定012SHA；40个shown文字resourcePx均一致、ellipsis0。native-settings-off-001为同PID/display及012SHA、SMALL/fs2/uiMode33/density3；31个shown文字资源一致/ellipsis0，其中BODY22、TITLE7、EMPHASIS1、SECONDARY1，不能写成31项全是正文，也不能把shown字段当全部都位于当前屏幕。测量时点各自独立，不能冒称9张每帧同时采到了这些配置。

off-after截图采集为00:18:52.760Z；native-off调用00:18:52.813Z–00:18:58.178Z，相邻约53ms起采且display/关键节点坐标一致，是相关时点配对，不是截图同瞬时View快照。原图实际完整展示关态提醒全文、服务地址右尾、帮助和修改服务地址按钮及卡片底，可关闭此**SMALL/system2/dark组合的可见尾段**缺口。

原生服务节点：switch272×48dp；btn_feedback、tv_server、btn_server各296×48dp，enabled/clickable=true，native visibleWidth/Height与完整View宽高相等。btn_server实际屏幕(96,1511)→(984,1655)，父scroll/fragment可用y184→1668，测量未出现该按钮View的祖先裁剪；feedback/URL/修改地址行无原生可见区域重叠。btn_server正文78px=resourcePx/raw13sp、1行/ellipsis0，maxLineWidth477px<content816px；URLmax843.50464px<888px、1行/ellipsis0。

这些是**真实native平台global-visible矩形与物理View边界相交后的几何**，不是从PNG/ui-safe bounds替代测量。文件实际没有hitRect/getHitRect/touchDelegate/clipChildren字段，所以仅可确认上述点击View可见尺寸与无可见裁剪，不能声称已独立测getHitRect、有效TouchDelegate/输入派发区域或全T5触摸验收。

LARGE slot-ready原PNG中的generic提醒全文与关闭/详情操作确实完整可见，两个操作自然2行。SMALL-slot-check中正文只显示约50px末段，属于**全slot捕获条件失败**；其关闭/详情单行与后续导航/讲解可见，不把这张标成完整提醒文本通过，也不判产品永久不可达。LARGE下方主导航在slot-ready时只有123px可见，但scroll002已显示完整，保留此局部视口差异。当前generic说明不等于首次实际A6提示；后续005首提醒未提供，继续NOT REVIEWED。


