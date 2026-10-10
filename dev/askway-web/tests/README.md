# Web 本地回归

这些测试使用现有 Node 和 TypeScript，在内存中转译生产源码。不会启动浏览器、写转译缓存、请求后端或加载真实高德 SDK；不需要安装依赖。

在 `askway-web` 目录运行：

```powershell
$env:TEMP = 'D:\AAA大三上\软件工程\.agent_tmp\askway-upgrade'
$env:TMP = $env:TEMP
$env:NODE_DISABLE_COMPILE_CACHE = '1'
$taskNode = 'C:\Users\wzc\.workbuddy\binaries\node\versions\22.22.2-6\node.exe'
& $taskNode tests/state-regressions.cjs
& $taskNode tests/ui-regressions.cjs
& $taskNode tests/map-lifecycle.cjs
& $taskNode node_modules/typescript/bin/tsc -b
& $taskNode node_modules/vite/bin/vite.js build
```

`state-regressions.cjs` 共 41 项，覆盖会话与版本状态、保存失败、未保存标识、条件与列表重试、签名凭证绑定的活动顺序及末段方式、预览不改变条件、显式采用、服务端撤销令牌、撤销失败与迟到响应、取消对话和并发读取隔离，以及刷新条件后的方案身份。0.3.1 协议用例还覆盖取消预览、保存前核对、无效核对不可保存、采用／直接保存／确认保存／撤销丢失响应后的同令牌重试，以及过期方案与乐观版本冲突的区别。

`ui-regressions.cjs` 共 29 项，执行真实组件回调和纯函数，检查中文输入法 Enter、失败草稿保留、非空交通方式、原子替换请求、真实时区／历史墙钟兼容、完整起终点、导航坐标、真实几何与示意线区分、未知费用、合并警告、历史页不保存隐藏草稿、在线交通与执行基准的显式切换，以及具体约束冲突与不确定提示的区分和在线页传递。新增撤销结果待确认的提示／重试与保存禁用，以及汇总／比较／历史列表／解释抽屉中公交未知接驳步行的小计语义（包括缺少新字段的历史响应和明确完整的零值）。

`map-lifecycle.cjs` 共 5 项，执行地图组件的真实 effect，以内存替身代替 SDK 和 DOM，检查选中样式/回调更新不重建地图、不重新缩放，以及加载计时器、错误监听、销毁和卸载后的迟到回调。

边界：Hook 与 MUI 在组件回归中使用内存替身；这些结果不代表 React 浏览器调度、实际页面尺寸、真实键盘输入法、高德在线鉴权／瓦片／导航页面或真机验收。生产构建产物仅写入本项目 `dist`。
