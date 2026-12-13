# 获批A方向 Android图标

用户已明确选择方向A。本次只更换Launcher资源，不改账号、版本、签名、缓存和行程数据；0.5.0/code8不变。

源图：工作区 `Askway-11-29-产品改造/设计审阅/图标方向A.svg`。深海蓝#082D3D、纸白#FAF9F6 A形路径与两端暖金#E8A33D圆点。

- `drawable/ic_launcher_foreground.xml`：108dp自适应前景，原512几何统一scale0.155和translate(14.32,16.18)。背景使用独立launcher_background，避免夜间主题改色。
- `mipmap-anydpi-v26/`：自适应前景/背景，系统控制mask。
- `drawable/ic_launcher_monochrome.xml` 与 `mipmap-anydpi-v33/`：Android13主题化单色mask，同一几何，不烘焙背景。
- 5个legacy密度：48/72/96/144/192px，圆角与圆形各一，透明外角；API24/25可解析相应mipmap资源。
- `scripts/generate-icon-a.py`：已有Pillow生成的重现脚本，不安装依赖；仅写工程资源和本证据目录。

验证：完整前景在864×864（108dp×8）像素图中检查中央66dp安全圆，越界不透明像素0；43个XML结构解析与adaptive/monochrome引用、10张PNG大小/透明通道检查通过。512大图、160/48/32/24px圆形/圆角/单色预览已目视，无路径接缝及裁切。Android13主题图标仍需API33+设备核验；MuMu API32只能验证自适应图标。

APK以本目录apk-artifacts.json及交付目录icon-a子目录为准，旧0.5.0预审包保持历史字节。
