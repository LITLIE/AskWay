# Web 本地回归

这些测试使用现有 Node 和 TypeScript，在内存中转译生产源码。测试使用内存替身覆盖回调与状态流；浏览器、后端和真实高德SDK在对应环境联调。

在 `askway-web` 目录运行：

```sh
node --test tests/*.cjs
npm run typecheck
npm run build
```

`state-regressions.cjs` 保留原 9 项会话与版本状态回归，并补充保存失败返回值、对话失败与保存为估算安排的提示。

`ui-regressions.cjs` 执行真实组件回调和纯函数，检查中文输入法 Enter、失败草稿保留、非空交通方式、原子替换请求、真实时区／历史墙钟兼容、完整起终点、导航坐标、真实几何与示意线区分、未知费用以及已保存核实清单。

`map-lifecycle.cjs` 执行地图组件的真实 effect，以内存替身代替 SDK 和 DOM，检查加载计时器、错误监听、销毁和卸载后的迟到回调。

组件回归使用Hook与MUI内存替身，覆盖回调和状态行为。React浏览器调度、页面尺寸、输入法、高德在线鉴权、瓦片、导航页面和真机交互需要在对应环境验证。生产构建产物仅写入本项目 `dist`。
