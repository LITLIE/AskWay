005 的 glyph-seven026-all12-001 实际会话完成了六个命令、三次 LARGE / SMALL / LARGE 采样和显式 quit，exit0、completed=true、failed=false。审计接受范围为真实 SDK Marker.options Bitmap 赋值和数值像素变化。原图显示站点与 POI 标记严重重叠，因此屏幕上19个标记可读性、GPU descriptor绑定以及完整 G5-04/06/A7 仍未通过。

三次样本均为 current012 APK、API32/Android12、display5、fontScale1、uiMode33（night），BODY45/39/45px、TITLE60/51/60px。地图原生完整可见矩形为984×660px，left48，top566/308/566。每次实际 layer=station 的站点是7个，序号0..6；layer=poi-graphic 是12个，每组1个成员、clustered=false、semanticCount0，SCENIC/PARK/SHOPPING/FOOD各3。此前 console 把站点统计为0是查询不存在的 station-number layer，不能改变真实数据。

同一条实际 JDWP 连接中的 host、online wrapper、AMap、MapView、Scene、六条 Polyline、7个站点和12个POI Marker/MarkerOptions 均保持相同对象ID。目标hash和zoom14.008436、tilt0、bearing0保持一致。各marker实际 options.getIcon、marker.getIcons首项和cache descriptor是同一个对象；Bitmap实际维度一致、未回收。57个icon引用对应33个唯一PNG，实际压缩原字节的长度/SHA、PNG签名、块CRC和IHDR尺寸均复核通过。每个tier更新descriptor和Bitmap对象；这些ID仅可在这个连接内比较。

数字站点PNG在SMALL改变，回LARGE逐一恢复原PNG和解码RGBA哈希。下面的白色前景包围框只量化解码像素，不能当作Android Paint或 textSize实测。原始station6大/小PNG已经直接查看。

| 站点数字 | 白色像素框 L / S / L | 白色像素数 L / S / L | SMALL像素变化 | 回LARGE恢复 |
| --- | --- | --- | --- | --- |
| 0 | 21×33 / 17×29 / 21×33 | 345 / 226 / 345 | yes | yes |
| 1 | 13×33 / 11×29 / 13×33 | 196 / 138 / 196 | yes | yes |
| 2 | 22×33 / 19×29 / 22×33 | 301 / 222 / 301 | yes | yes |
| 3 | 20×33 / 18×29 / 20×33 | 303 / 217 / 303 | yes | yes |
| 4 | 23×33 / 21×28 / 23×33 | 315 / 222 / 315 | yes | yes |
| 5 | 20×33 / 18×28 / 20×33 | 312 / 221 / 312 | yes | yes |
| 6 | 21×33 / 18×28 / 21×33 | 323 / 235 / 323 | yes | yes |

12个POI的category符号内容固定为✦/♣/▣/●，每个tier内同一类别的3个POI共享同一PNG。四类别的PNG与解码RGBA均在SMALL实际改变，回LARGE逐一恢复；源码把这些category符号经glyphIcon的BODY角色绘制，因此也属于真实category-symbol像素更新。它们的semanticCount始终为0、layer仍为poi-graphic，不能当作POI数字或正文内容变化。zoom14.008436>14，所有groupCount1，尚无任何cluster数字样本。

在glyph关闭时间2026-11-13T18:39:16.165Z前选冻结公共响应中最新generation3：HTTP sequence129、2026-11-13T18:36:17.969Z、fixture-seven-negative、status PARTIAL、12个公共item。对每个公共item.id直接UTF-8 SHA256，和三次实际memberIdHashes集合精确相等、类别逐一相等；没有旧fingerprint/rawSyntheticId算法替代。它们来自已注册受控合成供应商，不代表真实供应商或GPS。该请求对应6条真实供应商sample。冻结累计aroundCalls60、10contexts，各context≤6、各owner并发≤3，externalCalls0。glyph验证起点2026-11-13T18:37:13.763Z至显式quit2026-11-13T18:39:16.165Z的冻结HTTP事件/sample开始数为0；这个有界区间不扩展为永远0。

三张原始1080×1920 screen.png已直接查看，地图矩形完整在视口内。地图中间水平带的图形覆盖明显，站点数字大多被遮挡，仅有部分数字可见；全Rect不证明marker无遮挡。continuation026-all-categories-001原图四项均勾选，结果记录对PARK的普通checkbox tap；“显示全部已取得地点”只展开列表，不重置类别。此前PARK勾选状态的误解已经用普通复勾和当前12成员结果修正。

旧004 glyph-seven025-filter9-001的首LARGE确实有9个非PARK单点成员，直接UTF-8公共id hash可窄关联至当时HTTP124公共响应的非PARK子集。后续SMALL因FULL_SHOWN_HOST_REQUIRED失败，整个session exit1/failed=true、失败锁保留，因此不能将旧004整个session写成PASS。禁止用它与005跨连接数值相同的对象ID推断9→12同对象。

identity017 seven025-category-valid-session-001的三sample确实都是9个POI、7个站点，包括名为seven025-large-twelve-001的末样本；命名不证明12，也未证明类别循环。该state采集器使用不同hash/连接命名空间，本审计未把其fingerprint或对象ID与glyph连接混比。

Canvas、fontScale2、light、cluster数字、完整A5/A7、整轮Goal未建立。物理GPS、touch instrumentation、API34、instrumentation、IME均NOT RUN。nativeRendererVerified=false、bitmapTextSizeMeasured=false。此次工作只读全部源文件，只在本新审计目录生成完整选定证据副本、分析和SHA清单；没有设备/JDI/HTTP/服务/产品修改，也未改封存005/004/006。
