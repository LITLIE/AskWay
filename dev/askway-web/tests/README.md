# Web 本地回归

这些测试使用现有 Node 和 TypeScript，在内存中转译生产源码。不会启动浏览器、写转译缓存、请求后端或加载真实高德 SDK；不需要安装依赖。

在 `askway-web` 目录运行：

```powershell
$env:TEMP = 'D:\AAA大三上\软件工程\.agent_tmp\askway-upgrade'
$env:TMP = $env:TEMP
& 'D:\nodejs\node.exe' tests/state-regressions.cjs
& 'D:\nodejs\node.exe' tests/ui-regressions.cjs
& 'D:\nodejs\node.exe' tests/map-lifecycle.cjs
& 'D:\nodejs\node.exe' node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit
& 'D:\nodejs\node.exe' node_modules/typescript/bin/tsc -p tsconfig.node.json --noEmit
& 'D:\nodejs\node.exe' node_modules/vite/bin/vite.js build
```

`state-regressions.cjs` 保留原 9 项会话与版本状态回归，并补充保存失败返回值、对话失败与保存为估算安排的提示。

`ui-regressions.cjs` 执行真实组件回调和纯函数，检查中文输入法 Enter、失败草稿保留、非空交通方式、原子替换请求、真实时区／历史墙钟兼容、完整起终点、导航坐标、真实几何与示意线区分、未知费用以及已保存核实清单。

`map-lifecycle.cjs` 执行地图组件的真实 effect，以内存替身代替 SDK 和 DOM，检查加载计时器、错误监听、销毁和卸载后的迟到回调。

边界：Hook 与 MUI 在组件回归中使用内存替身；这些结果不代表 React 浏览器调度、实际页面尺寸、真实键盘输入法、高德在线鉴权／瓦片／导航页面或真机验收。生产构建产物仅写入本项目 `dist`。
