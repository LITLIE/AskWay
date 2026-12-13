# AskWay G5 当前包原截图目视验收（阶段记录）

本代理已用 view_image(original) 分别读取 35 张实际 screen.png：基线深色 STANDARD 7 + LARGE 7，压力 21。已保存逐帧观察和每张原图 SHA256，未发现新增确认可见缺陷。没有用合成图替代原图。

当前包 SHA256：3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d；API 32。基线采集 42/42、actual-audit 2304/0、像素对比 508/0；压力采集 21/21、actual-audit 1152/0、像素对比 185/0。机器证据为既有当前包文件的只读复核，本代理未重新连接设备或执行测试。

前代理邮件历史称基线浅色21 + 深色SMALL7共28帧无新增可见问题。该历史不计入本代理已目视数量。父任务现在追加这28张的正式独立目视复核，逐张读取前保持 NOT REVIEWED。

压力三组 account-settings/account-settings-end 原图各自字节相同；大选项完整可见，设置底部范围未补足。浅色2.0的123.45下沿位于当前滚动视口与导航边界局部；局部滚动内容不等于永久不可达。长账号标题完整换行；单行输入字段为当前水平可见片段。部分压力日期/金额及现场地图下部没有同时进入截图。

物理GPS、物理触屏、API34+、instrumentation、真实IME、全键盘覆盖、综合A1-A6链路未执行。fullT5、fullKeyboard、integratedFlow均为false。本记录不宣告完整T5或综合验收通过。
