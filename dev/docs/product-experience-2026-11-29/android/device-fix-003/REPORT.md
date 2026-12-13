# 设备修复003：动态描边按钮夜间文字对比

真实MuMu候选002截图a35-current-recheck显示发现路线预览中的“向前移动/向后移动/移除地点”继承Material默认colorPrimary #0B6E99，在对话框灰底#424242上过暗。

修复：为全部本轮新建描边按钮统一调用ActionButtonColors.outlined；ContentFragment按钮、AccountFragment新增动作、TripDetailFragment分享动作均覆盖。文字与图标使用现有text_action ColorStateList（浅色brand_dark #082D3D；夜间brand_dark #83D3EF；disabled使用各主题ink_secondary），边框使用独立状态selector，ripple使用主题brand_dark的12%混合色。保留原生disabled语义，不靠一条静态hex覆盖颜色。

验证：既有资源颜色45项检查0失败；新增21组enabled/disabled/pressed混合色，对浅/深surface/背景/variant与截图采样的灰底#424242检查全部≥4.5:1，最小4.682:1。这是资源及实际旧背景采样检查，新APK的实际按钮像素和交互仍由主代理在同一MuMu验证。

本次不修改旋转策略、地图或业务接口；debug先交付，release待设备收敛统一构建。
