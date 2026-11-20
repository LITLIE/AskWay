# 七站20候选：实际负例与公开响应独立审计

本次独立验证 **37项、0失败**。接受的是候选012、修订7、`fixture-seven-negative` generation3的实际六次供应商采样与公开响应：十二个原有效点全部返回并保留，七个应用负例实际返回后被排除，一个300米采样圆外负例没有进入供应商返回。`fullA5Accepted`、`fullA1Accepted`、`fullA7Accepted`、`fullIntegratedAccepted`均为false。

可重复只读入口为 [verify.mjs](verify.mjs)，使用 `--verify`。原结果见 [result.json](result.json)，来源与完整快照清单见 [sources.json](sources.json)。审计不运行设备、ADB/JDI、HTTP、SQL、后端或产品测试；只有本新目录被写入。

## 实际来源与身份

候选SHA为 `3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d`。实际前台只读身份样本与保护读取的修订7匹配：同所有者、`V-7caa2f5d-20a1-4522-8e9b-5f9379aa6699`、`J-9cb016f5-6081-4548-b792-a1272993afba`、epoch0。七站完整stopId、顺序、名称、GCJ02坐标、USER_TEXT、未核验、stay0与原七站夹具逐结构相同；五个WAYPOINT、零库内活动、六个路段、MANUAL成立。

准备过程用既有生产new/condition/confirm/generate/proof/save/owned读取接口，在已经隔离的backend011中保存版本7，原V5/V6保护重读在生产者中作完整事实比较。审计绑定了生产者源码SHA与13次成功规范化请求；没有将这个API准备写成A1自由设点UI验收，也没有直接SQL打开业务库。

冻结公开响应为HTTP115，实际采样42–47与其context SHA直接相同，ownerHash与前台实际用户UTF-8 SHA一致。原始夹具的 `executed=false / PROPOSED_ONLY_NOT_LOADED` 是准备时历史标记；实际generation3选择记录、20候选SHA、六采样与公开响应另外证明了执行，没有改写原夹具的历史状态。

## 七个应用负例与一个供应商负例

下表的“实际送达”来自 `rawReturnedSyntheticIds`，最终未保留来自同次公开响应。距离使用实际六采样坐标与受控用户锚点直线进行独立计算；不把夹具原预测或这组距离称为SDK真实道路测量。

| 原始候选 | 实际样本 | 最终保留 | 独立支持事实 |
| --- | --- | --- | --- |
| `g5-a5-negative-category` | 42 | 否 | type010000不属四支持类；距受控直线70米、距有效点72.801米、距用户锚点259.615米，避免用30米去重冒充类别过滤 |
| `g5-a5-negative-corridor-100p1` | 42 | 否 | 距直线100.1米；距实际采样141.492米，已进入300米供应商返回；距有效点50.1米 |
| `g5-a5-negative-same-name` | 45 | 否 | 名称归一化为原seven-1，位置在后续路段；距最近有效点99.9997米，避免混入30米近邻原因 |
| `g5-a5-negative-near-20m` | 42 | 否 | 名称不同，距已保留seven-2约19.99994米，落在30米去重范围内 |
| `g5-a5-negative-origin-anchor` | 42 | 否 | 与ORIGIN精确同坐标，名称不同 |
| `g5-a5-negative-waypoint-anchor` | 43 | 否 | 与WAYPOINT精确同坐标，名称不同 |
| `g5-a5-negative-destination-anchor` | 47 | 否 | 与DESTINATION精确同坐标，名称不同 |
| `g5-a5-negative-sample-radius` | 没有 | 否 | 距最近真实采样502.493米，六采样均在300米外；距受控直线50米，因此是供应商未返回，不计作应用过滤成功 |

实际不同原始ID总数为19，等于十二原有效点加七应用负例。最终按路线顺序保留 `seven-1` 至 `seven-12`，四类SCENIC/PARK/SHOPPING/FOOD各3。公开实际ID是本次加盐24位十六进制ID；来源名字、typecode、坐标和amap来源逐点对应唯一原候选，没有拿夹具例示ID代替实际公开ID。结果附有每个公开ID的直接UTF-8 SHA供后续SDK member关联，**本次没有该关联通过声明**。

公开响应是经绑定生产者校验的投影，保留实际分类、坐标、距路线、位置、coverage及有效可选字段。十二项均无rating/summary；生产过滤与导出代码的有效可选值守卫已绑定。投影不会保留无效原始可选值，因此本报告不声称拥有未改动的全部HTTP响应原文或独立留存了每个无效可选原值。

## 配额、覆盖与失败口径

当次coverage为PARTIAL：18候选采样、选定6、实际尝试6、成功6、失败0，六段均列为不完整，原因SAMPLE_LIMIT。有效12点低于每类8/总20上限，负例缺席没有被结果配额损失替代。冻结累计48调用来自八个独立上下文，每个均不超过6；不能称同一context48次。生产者实际owner在途计数峰值为3，当前六请求的毫秒区间在同时间边界先结束后开始时亦为3。相邻时间戳有毫秒精度限制，精确峰值以实际计数器为证。外部调用为0；受控supplier和禁止外部origin的源码守卫绑定保持。

分类第一轮没有形成12→9。`continuation024-seven-parks-off-001` 在当前目标已不存在时失败，只进行了uiautomator读取，没有投递input/tap。随后两个identity样本虽然同V7、正常同连接quit且available，但 **两个maps.poiMarkers都为空**，包括名称为all-before的那个。现场状态另显示“沿途查询已过期”。样本命名不能代替实际集合，故 `category12to9Accepted=false`、`sdkPoiAssociationAccepted=false`。

## 原图范围

独立子代理逐张直接view_image并核对UiSafe，报告见 [visual-review.json](visual-review.json)。V6→V7确认正文与三个按钮完整；七站纯锚点正文和0/0进度完整。该现场图提醒关闭/详情只有上部字形，位于播放器/滚动边界，不作为完整点击区证明。POI顶部图完整显示12点汇总、四类勾选、覆盖不完整及额度用完，但只有seven-1、seven-2的详情整行可见；seven-3的节点高度5px，不能把UI树文本当作该行已显示，更不能称十二详情同框。

## 保留审计器失败

第一次语法错误在任何来源复制前发生，源码和诊断保存在 [first-syntax-failure-001](first-syntax-failure-001/diagnostic.json)。第一次可执行审计37项有一失败：错误地把公开geometryRevision直接比成六段原始digest。其源码、结果、来源清单与完整快照保存在 [first-record-failed-001](first-record-failed-001/diagnostic.json)。当前生产 `ref` 的公开值是 `revision:SHA256(contextId:revision:bindingIdentity)`，bindingIdentity还含行程事实和路段身份，属于不透明上下文引用。现检查真实context联结、公开格式与生产ref守卫；没有为错误的手算摘要创建新的验收地板或新增HTTP。

最终37份来源分列32份完整快照、5份当前生产构建源码只读引用，初失败快照另保留；集合有重叠，不相加为独立产品测试数。来源和审计产物SHA通过结束复验，旧实际证据、主文档、产品源码、设备和数据库均未修改。剩余类别交互、SDK member/glyph、详情尾部、失败恢复、A1三入口/三role、三模式与完整A5/A7继续由根任务执行；物理GPS/触屏/API34+非线性/instrumentation/真实IME不在本审计范围。
