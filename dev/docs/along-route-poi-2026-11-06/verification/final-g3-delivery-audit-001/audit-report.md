# G3 最终逐项验收与交付独立审核

本报告依据原Goal及T0–T7/G3-01–12审核当前产品与真实证据。只读产品、测试、公开证据和已登记恢复原件；未操作设备/接口/DB，未构建或重跑测试。没有读取private expected内容、凭据、token或输出完整地址/轨迹。新生成材料仅本目录，主文档更新已由Root独占授权。Goal保持active/goalComplete=false，最终工具标记由Root完成。

## 审核结论（文档更新前）

原产品、A5、实际SDK、加入/保存/冷恢复/原V1正常恢复门槛已经有充分当前证据，未发现新的可操作P1/P2。当前仅需统一主Docs并完成新source inventory/只读rollback。完成这两项后才可将T7和主验收状态写为通过；本报告不提前执行Goalcomplete。

已全文读FD operator REPORT/CLOSURE，并只读验证16条proof chain中的15条公开材料SHA全匹配；第一条private expected内容未读取，保留已由前次独立审查绑定的a078权威SHA。九个包绑定source、16protected和实际47,365,338字节FD APK均重新哈希匹配。详见bindings-before.json。

| 原任务 | 通过证据与理由 | 保留的范围说明 |
| --- | --- | --- |
| T0 基线/隔离/契约 | 当前未提交G1/G2、80基线/16保护、完整before登记及新路径不存在状态；353/72/231/225/243新基线；独立fixture/contract | 不以旧HEAD替代成果，不创建“当前件作为preG3原件”；原件和拒清目录保留。 |
| T1 几何/采样/过滤 | source=amap合法FULL/PARTIAL唯一走廊；非法FULL/NONE/estimate/offline/noMovement/gap0外呼；400m/leg8/全24/均匀6与100m/30m精确边界、全锚点/活动排除、异步确定性、8/20配额 | 点数/计算有界、重复经过及缺口不虚构；真实14候选→6只作为额外实际证据。 |
| T2 v5 around | 最小真实v5 probe/可选business字段，当前provider/schema/安全错误测试；真实七站BIKE16 | 不是v3关键词或SDK瓦片成功；旧WALK NONE失败与超时保留。 |
| T3 context/预算/队列/LRU | 当前server406真实认证API及fixed003 Seven6/Four7；真实HTTPsingleflight6/max3、超时后3槽直到actualEnd0、过期passive不复活、receipt/adopt/undo/save lineage；当前Android双consumer共享及Web17 | host/selfcheck不是设备测试；FD两次TTL分隔refresh是两个event；原Add的双页live窗口MISSED保留。没有统一三页TTL新增门槛。 |
| T4 Web | Web288；13/19/23/8/17/17=97各scope；新official视觉attempt00317/17，真实道路/分类route、桌面/390px、map1/destroy0/六线/extraFit0 | 路线/POI/location合成、软件GPU，官方SDK/真实瓦片与真实vendor A5分别报告；新visual17不另加成114。 |
| T5 Android两页 | FD Tour四类12、8off/on、n4两不同成员；Planning独立新GEN六点、四控件8off/on、n2两不同成员/详情，双方同SDK/主pins/Polyline/fit-path0；当前317/37fresh、335JVM及本地排序/fence测试 | Planning本批SCENIC/PARK为空、只有SHOP/FOOD，不称四类都有数据。共享generic图标生产路径与Tour真实四类共同证明分类能力；不为补空类造数。 |
| T6 导航/加入/持久化 | Cancel002零业务写；真实preApply a078五事实→field1/confirm1/gen1/save1(created V2)→三个rawJSON/API→真实Room007/009；production cold compound；正常原scope历史V1恢复及Room011 | UUID从本地生成，未直接比较raw supplier ID；没有冷JDI全坐标读取；URI实际WALK回退/人工返回与主机五方式分层。 |
| T7 全集成/交付 | 合成七站12、真实七站16，当前新floor406/72/288/317/335，FD安装/包18check，实际两页与正常恢复齐备；设备cleanup12calls exit0；自有host3进程终止事实 | 主Docs/source inventory/readonlyrollback在本轮最后完成。Goal工具暂未complete，未commit/push/merge/release。 |

## G3-01–12逐条审核

| 条目 | 当前结论与具体支持 |
| --- | --- |
| G3-01 | 通过：当前几何/API测试验证合法真实片段、不桥gap及非法/离线0外呼；SDK画线不能替代几何资格。 |
| G3-02 | 通过：候选400m/8/24/均匀6与完成顺序确定性，实际A5 14→6；不是只检查最终返回数。 |
| G3-03 | 通过：当前真实API/promise6/3、singleflight/失败不退款、取消后实际结束才释放、采用撤销/补拉lineage；Android共享store query1和Web当前意图/重复/分类case；native分类/成员0新增query。 |
| G3-04 | 通过：独立队列不占原operation lock，主route先返回，3s/7s不延长主deadline；失败局部提示；实际保存、过期保主线、backend不可达cached继续。 |
| G3-05 | 通过：100m/同名或30m精确边界、全部锚点/活动排除、细类/稳定异步、每类8/总20；真实16按4/2/5/5分布，阈值未降。 |
| G3-06 | 通过：LRUprofile/geometry/time/revision/owner隔离，部分结果不伪完整；restart/expiry/evict旧ID不复活；真实cold不恢复POI/context；原scope正常恢复不新建旧预算。 |
| G3-07 | 通过：同七站fixture经API/生产DTO/Web显示12，当前FD Seven Tour实际12；Five Planning六点是不同有效数据范围，不要求每个新生成都≥8。 |
| G3-08 | 通过：真实v5七站BIKE50候选→16、6请求/max3、5成功1超时、PARTIAL覆盖；原≥8和全部过滤配额保持，不用受控SDK/vendor0代替它。 |
| G3-09 | 通过：三处已有实际SDK分类/列表/互选/详情/聚合与对象fit断言；Planning空类别行为、实际两成员与Tour四类generic图标共享路径说明完整能力；没有“每页本批四类均有数据”额外门槛。 |
| G3-10 | 通过：生产前方排序测试覆盖有效行进/已过、无位置/粗略/过期/selfcross/gap/跳点/反向/previous/progress冲突；实际invalidtimestamp fallback、位置preview0新query/followoff/audioidle。未宣精准GPS实测。 |
| G3-11 | 通过：原URI五方式/编码/GCJ02测试与实际WALK fallback；Cancel0写；原G2加入proof链与完整五facts raw/API/Room；cold与原V1正常历史恢复、其它scope/progress/owned rows保持。 |
| G3-12 | 产品/包/回归/设备通过，最终文档/回退在本轮完成：317与335重合分别计数、37fresh XML、instrumentation未执行不冒通过；原签名/包名/versionCode7/min24/音频20/so2/权限资源18check、实际FD SHA匹配。 |

## 三个容易扩大或缩小原范围的判断

Planning的六点真实数据只有SHOPPING/FOOD，SCENIC/PARK为空时开关仍正确改变可见集合且不重新查询/fit，实际不同成员可选并展示来源/覆盖。分类图标由两页共享的generic SDK生产函数依category选择，Tour七站已实际渲染四类，当前source绑定相同。原计划要求四类能力及实际SDK行为，没有要求每页每一批有限采样必须命中所有类别。故该范围可通过，但文档不得写“Planning本批四类都有数据”或“五点六POI是七站A5”。

G3保持原讲解/执行要求由未改的原音频/Trigger/进度边界、16protected/包字节及当前原回归断言支持，实际POI交互audioidle、无新库活动/进度目标、跟随关闭保持作为新功能非干扰证据。它不证明零库活动fixture中的旧库景点MANUAL全验；原G3没有要求另做20音频逐一实际播放。旧G2phone/GPS待同步与用户G2完成声明保留，不自增物理手机/GPS门槛，不改旧G2表。

初帧chronology INCOMPLETE、late latch/gate、API29/24证据分层保留，实际正常HAS_DRAWN/focus/UI/SDK足够证明新载荷可用；不新增完整因果trace门槛。caught TypedArray UOE1发生在main且已caught/resume，成员与对象稳定成功；没有无处理崩溃或持续失败的因果证据，不猜测产品patch，也不能把callbackException写为0。导航BACK/ownStack失败与人工返回分层，不改成automatic return。

## 冷恢复与原V1的最终证据

V2冷恢复采用[独立compound](../review/native-cold-compound-evidence-001.md)：真实App origin/scope TCPrefused、新12180、正常缓存选择、UI063同一tv_current_stop全五名称5/5有序，UI→Room003→恢复reverse的严格顺序；完整实际Room九字段/3WP及生产codec逐字段无损路径和当前codec真实运行测试。未直接JDI采齐cold DTO，不需要UI逐坐标显示。Host Room分析自身decode=false保留，它不是App自然生产路径没有执行过的结论。

原V1已正常原origin/同stableUid登录、历史选择保存安排1并确认；实际UI078、Room011四facts/execution1匹配，当前origin/user/scope布尔全部真。Room010→011八条owned完整行、exec_progress、其他四scope tripstate与latest不变，执行有意2→1。没有从hostOrigin改App指针或直接DB/auth注入，不借host selfcheck账号的beforeHash。

## 最终收尾审核

设备[CLOSURE](../../device/mumu/fd-firstframe-001/CLOSURE.md)及cleanup12call均exit0，实际reverse/forward=[]、专用ADB4120/65071消失；VM/App保留原V1。旧UI temp无ownership证明所以未删，工作区cache/profile/DB-WAL-SHM/old/refused/before全部保留。

Host [最终报告](../final-own-host-cleanup-001/report.md)有最后真实ledger：Seven12/Four18都是跨独立event、各ctx≤6/max3且active0；两个fixed服务正常stop退出0。原只读restore服务Ctrl-C包装exit1如实保留，PID44796/58470与两fixed PID/port均实测absent，不以exit1伪成0或重启来刷记录；原来源三件和版本/偏好行不变。此过程是自有进程收尾，不计新验收测试。

## 文档与只读回退的最后步骤

将contract/REPORT/acceptance/progress/README/summary统一到本审核结论，保留历史snapshot，不复写旧G1/G2验收。主矩阵先保留T7最终化待，之后执行既有finalizer和readonly rollback不Apply，量实际path/original数和hash。若通过再将主验收状态写通过，并再次对最终文档hash执行只读preflight。无需新的build/test，因为产品source/包绑定无变化；不拿旧XML当本次。

最终Goal标记仍由Root工具完成，本轮summary.goalComplete=false和goalStatus=active保持。G4仅链接既有推荐/轻提醒接手入口，复用G3必要POI投影/coverage/预算与G2质量门控，不在本轮实现新提醒/语音/AUTO/MIXED。


## 最终化结果

主六文档已统一为原G3验收通过；历史snapshot、G2归档pending及上述窄证据范围保留。最终文档状态更新后既有finalizer和readonlyrollback均exit0，不Apply；实际88 exact路径、41 complete原件（595874字节）、40 direct恢复原件、original SHA不匹配0。source-delta SHA 60fddd4777e3d335a8fc1bedfe1b66be1c2a6e2ed30644f52b91382c05c72033。Stage1/最终Stage2两次preflight分别保留，第二次因验收状态文本更新后需要绑定最新Docs，不是重复产品回归。

result.json确认T0–T7/G3-01–12全部原门槛满足，Goal仍active/goalComplete=false，等待Root调用最终工具；没有新增build/tests、设备/DB操作或私有expected内容读取。
