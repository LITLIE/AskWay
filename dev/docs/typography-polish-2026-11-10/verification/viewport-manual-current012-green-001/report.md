# 候选012手动坐标受控高度独立审计

本次限定范围 PASS：44项审计，0项失败。读取本轮真实原生数据与7张原截图，审计者没有设备操作、产品修改或重复运行产品测试。

候选012 SHA：`3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d`；实际API32、LARGE、系统fontScale2.0、深色、density3、显示6。设备安装记录与当前工作区APK逐字节SHA一致；截图通过同一活Jdwp会话、当前载荷记录与实际显示6绑定，截图本身没有另嵌APK哈希。全部源文件读前/读后SHA一致，逐文件清单见result.json。

原候选011真实RED为三个输入自身61.33dp而滚动视口只有30dp。候选012同字体输入下，400dp窗口的实际内容视口239.33dp，320dp为159.33dp。没有缩小TITLE120px或BODY90px。

| 受控高度 | 名称 | 纬度 | 经度 | 正常动作 |
| --- | --- | --- | --- | --- |
| 400dp | bottom原生帧完整278×61.33dp | 同帧完整278×61.33dp | 同帧完整278×61.33dp | 取消/预览各286×60.33dp，完整可见 |
| 320dp | start原生帧完整278×61.33dp | bottom与edited帧完整278×61.33dp | bottom与edited帧完整278×61.33dp | 取消/预览各286×60.33dp；实际正常点击预览关闭子表单 |

“完整”指实际getGlobalVisibleRect与View边界交集在像素容差内覆盖全控件，启用点击区域宽高≥48dp。滚动途中其他字段可以移出视口；没有把某一帧的局部裁剪当作整条内容永久不可达。TITLE为完整原16字、2行、120px、资源120px、ellipsis0；400dp归顶原图完整显示。320dp现有帧继承滚动位置，标题随滚动移出，未声称该高度已经取得全标题归顶原图。

320dp实际纬度从22.25经正常输入改变为22.20，光标在第5字符末尾；名称与经度113.55仍保留。11:40:13正常点击“预览候选”，11:40:17原图中子表单已关闭，父路线点弹窗仍在；没有确认候选或应用父草稿。随后11:40:18恢复并退出同一控制会话，原width=-2/height=-2/gravity17/softInputMode32逐项恢复，run/session记录restorationConfirmed/quitCompleted/allTouchedWindowsRestored均true。

实际原图已目视：

- [viewport012-manual400-top-screen-001](../../device/viewport012-manual400-top-screen-001/screen.png)：400dp完整标题与名称；纬度部分、经度需滚动，两个动作完整
- [viewport012-manual400-scroll-001](../../device/viewport012-manual400-scroll-001/screen.png)：400dp滚动后名称/纬度/经度全部完整，标题上部随滚动移出
- [viewport012-manual320-start-screen-001](../../device/viewport012-manual320-start-screen-001/screen.png)：320dp保留原滚动位置，名称完整，纬度部分、经度需滚动
- [viewport012-manual320-scroll-up-001](../../device/viewport012-manual320-scroll-up-001/screen.png)：320dp再滚动后纬度/经度完整，名称上部随滚动移出，两个动作完整
- [viewport012-manual320-lat-focus-001](../../device/viewport012-manual320-lat-focus-001/screen.png)：320dp正常点击纬度后出现输入光标/选择柄
- [viewport012-manual320-lat-edited-screen-001](../../device/viewport012-manual320-lat-edited-screen-001/screen.png)：320dp纬度22.20与末尾光标清楚，经度113.55仍完整
- [viewport012-manual320-preview-001](../../device/viewport012-manual320-preview-001/screen.png)：320dp正常点击预览候选后子表单消失，原路线点父弹窗仍显示；未确认或应用父草稿

限制：

- 真实IME未执行；只按直接用户授权审计400/320dp受控窗口高度替代。
- 400dp未逐字段编辑或点击提交；该高度仅几何、滚动和原图可见性。
- 320dp仅纬度实际输入22.25→22.20及预览候选关闭子表单；未确认或应用父草稿。
- 320dp标题已测TITLE/120px与无ellipsis，现有原图未包含320dp滚动归顶全标题帧；完整标题原图来自400dp归顶。
- 不是全部键盘窗口、256字备注、长名称、三档即时状态保持、深浅全矩阵或T5完整验收。
- 物理GPS/物理触屏/API34+非线性/instrumentation仍未执行；本审计没有设备操作。

本结果只关闭上述手动坐标局部RED复验；fullT5Accepted与fullKeyboardAccepted均为false。父代理另做停留/备注及其他窗口，不使用本报告扩大范围。
