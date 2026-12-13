# Independent Web explicit-version intent review

由server agent对Web作者的新意图接线做只读复核；没有修改Web/backend产品，没有重跑heavy suites或操作浏览器/设备。新增报告路径在写前Owner server登记，旧review未覆盖。

**结论：未发现需要修复的P1/P2。** 当前六文件SHA与作者冻结 `web-version-intent-001/green-002/source-audit.json` 逐一一致。独立复核涵盖完整operation、新endpoint/type、AppContext显式wrapper/error投影、TripsPage按钮和生命周期接线、新14用例。

## 核查结果

- 普通latest、version、列表/effects和openVersion没有prepare。仅明确全版刷新begin调用POST空JSON；same-version GET将opaque意图置于alongRouteRefreshIntent query，原签名/保存proof与查询几何入口不变。
- `VersionRouteRefreshOperation` 的意图/依赖/scope/version/epoch/flight均为JS private字段。state只有安全phase/notice/canRetry；规范化只保留token/expiry，不保留供应商多余字段。没有将意图放进AppContext值、trip DTO、Preference、localStorage或日志。
- 同operation重试复用prepared标记与同token；flight合并并发开始。token失效或prepare失败不自动renew，保留主detail并去掉沿途context。仍有效token收到无context时仅局部notice，不撤销原版本。
- scope/version bind和cancel递增epoch，迟到prepare不发旧GET，迟到GET不写新operation state或清新flight。页面保存当前version，在失败/旧响应时保持原显示；点击另一版本、账号变化和unmount关闭旧链。
- AppContext新wrapper还检查真实session epoch及页面current predicate。active显式错误经routeReferenceError仅重建安全Error/ApiError code与固定message，不复制原message/data/URL/token；实际ApiError认证code仍走原handleError。旧scope错误在安全投影/handleError之前变AbortError，不影响新账号。
- `loadTripById`只返回detail，没有把显式意图或未过滤fallback detail写入global latestTrip；operation随后对失败授权结果strip ctx，页面使用该返回结果。历史页仍无新location流、watch、G4行为或持久化。

## 作者验证证据的独立核对

核对green-002 tests-run.json各run实际计数总和 **288/288**，全部exit0；typecheck-run.json exit0、build-run.json workspace隔离Vite exit0。原231与此前G3 43范围保留，新意图14组。源码哈希核对完成；这些运行由Web作者执行，不能称为此审阅者重跑或设备/真实server/browser通过。

测试包括被动读取、准确POST/GET字段、私有意图serialization、retry/并发、old-server失败/expired token fallback、迟到prepare/GET、真实production AppContext/page harness接线、账号/版本迟到与active auth安全投影。原失败红001/002和首绿001保留，末稿与green002一致。

## 最终六SHA

| Path | SHA256 |
| --- | --- |
| src/api/types.ts | 1675abf93160620358b9707230ff7a270e7b35ec5adf5a803a5ffdf37ad1848c |
| src/api/endpoints.ts | 3c075fd71475dcba15061b309b8b19fd670489ab121a520618277bb9a50eefd9 |
| src/state/AppContext.tsx | 6b31a32dd08c0c2df8a170a51ff85d6e1629b3c1a2914c7daf5b106edf373483 |
| src/features/trips/TripsPage.tsx | bb416e7d327861b517c542b07de5d4a5dda1dd5233ad1e3e0ddab85f9e872333 |
| src/features/trips/version-route-refresh.ts | 13445f29fe3dd0932b93166131731292e36164f3f1dd82d62c91b17571ab73bb |
| tests/along-route-pois.cjs | 949b9e590f3f99c346cd737bed0589bdb94012ef2518882843a0bb252417517f |

路径均相对 `dev/askway-web`。签核范围为上述静态契约/逻辑、源哈希及作者主机证据审读。根代理仍需运行新server-issued意图的真实全端相关回归、新Android包及批准后的设备验证；此报告不扩充Goal门槛或物理定位声明。
