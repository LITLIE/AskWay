# 候选012输入窗口独立审计

限定范围通过：66项，0失败。手动坐标现有独立44项不混入本计数。读前读后121源文件SHA一致。审计没有设备操作、产品修改、重复产品测试或状态文档修改。

包SHA：`3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d`；实测API32/density3/深色/系统fontScale2.0。受控400/320dp窗口的实际ScrollView分别239.33/159.33dp，保持TITLE120px、BODY90px。停留61.33dp、备注104.67dp在各高度都有记录为完整且点击区域≥48dp的滚动帧。两个按钮各286×60.33dp且无祖先裁剪。320dp完整14字标题原图清楚，两行未省略；滚动后标题移出，输入可达。

备注通过普通display6输入写入26字符受控ASCII。320dp实际末尾光标26、两行完整、停留0保留，400dp恢复高度后保留。最后320dp帧中备注外框有4.33dp裁剪，实际文字两行仍完整；已有先前320dp edited帧完整覆盖整个备注控件，不将最终帧描述为全控件完整。

同一窗口/root38/21的原width=-2、height=-2、gravity17、softInputMode32在restore/quit后逐项匹配，restorationConfirmed、quitCompleted、allTouchedWindowsRestored均true。后续已开窗口小/标准/大真实BODY分别78/84/90px；26字符与末尾光标保留，epoch0，App PID不变，末root21不变。切档由主机主线程事件触发，与设置页点击验证分开。大档恢复后原图已目视，小/标准本轮是实View数据。

新004关闭会话重新受控320dp，正常点选“更新草稿”后仅关闭子窗，父窗仍显示“取消编辑”；然后精确restore/quit确认原参数。其后正常取消父草稿，规划页重现。400dp没有实际更新操作。

7张手动坐标原图已实际目视并登记在现有44项报告；本审计另目视以下10张停留/备注及关闭原图：

- [viewport012-stay320-top-screen-001](../../device/viewport012-stay320-top-screen-001/screen.png)：320dp归顶标题完整两行，停留字段部分显示，备注需要滚动；取消/更新草稿完整
- [viewport012-stay320-scroll-001](../../device/viewport012-stay320-scroll-001/screen.png)：320dp滚动后停留0和备注提示全部文字可见，两个操作完整
- [viewport012-stay320-bottom-screen-001](../../device/viewport012-stay320-bottom-screen-001/screen.png)：320dp底部备注完整，停留字段上部随滚动移出；两个操作完整
- [viewport012-stay320-note-focus-001](../../device/viewport012-stay320-note-focus-001/screen.png)：320dp正常点击备注，输入光标清楚，备注提示完整两行
- [viewport012-stay320-note-edited-screen-001](../../device/viewport012-stay320-note-edited-screen-001/screen.png)：320dp实际26字ASCII备注换为两行，末尾光标可见，停留0保留
- [viewport012-stay400-bottom-screen-001](../../device/viewport012-stay400-bottom-screen-001/screen.png)：400dp原26字备注和末尾光标仍在，停留0与两个操作完整
- [stay-existing012-large-screen-001](../../device/stay-existing012-large-screen-001/screen.png)：窗口参数恢复后大档：标题、停留0、26字备注两行与末尾光标及两动作完整
- [resume012-stay320-close-bottom-001](../../device/resume012-stay320-close-bottom-001/screen.png)：320dp新关闭会话底部原26字备注两行完整、停留0和更新草稿完整
- [resume012-stay320-update-001](../../device/resume012-stay320-update-001/screen.png)：正常点击更新草稿后仅停留/备注子窗关闭，路线点父窗和取消编辑仍在
- [resume012-parent-cancel-001](../../device/resume012-parent-cancel-001/screen.png)：正常点击取消编辑后父窗消失，规划页面重新可见

限制：

- 真实IME未执行：只有用户明确批准的320/400dp受控高度替代。API32/density3/深色/LARGE/system2.0是本次平台范围。
- 手动坐标44项只覆盖原报告所列几何、滚动、纬度输入及正常预览关闭子表单；没有确认候选或应用父草稿。
- 停留备注400dp只有两动作尺寸与完整可达；320dp另有正常点击更新草稿关闭子窗及取消父草稿实际证据，未把子窗更新扩写为业务应用或保存。
- 400dp停留表单归顶由原生View数据完整覆盖，目视原图为400dp底部；320dp归顶和滚动原图已目视。
- 三档当前已开窗口真实View及光标/26字符保持已核对；tier切换通过主机主线程事件触发，未测设置页正常点选路径；小/标准本轮没有独立原图，仅大档有目视原图。
- 26字符是受控ASCII内容，不代表256字中文备注、长站名、所有弹窗、全浅深矩阵、地图/业务/播放器状态或完整T5。
- 物理GPS、物理触屏、API34+非线性、instrumentation仍未执行；审计者没有设备操作或产品代码修改。

本结果只闭合列明的输入几何、滚动、26字符与光标及窗口参数恢复和320dp正常关闭证据；fullKeyboardAccepted/fullT5Accepted保持false。
