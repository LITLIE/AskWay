# 只撤G5的完整原件与只读恢复方案

pre-G5原件来自2026-11-10当前未提交G1–G4工作区完整字节，在工作区 `.agent_tmp/askway-g5/before/originals.json` 及 `files/`。新增路径登记原不存在；不使用旧HEAD或pre-G4备份撤G5。

在Git根运行 `node dev/scripts/finalize-typography-polish.mjs` 更新当前登记清单，再运行 `node dev/scripts/verify-g5-rollback.mjs` 做只读预检。它检查完整原件与当前SHA、全部登记身份、规范路径、重复/上跳/越界、symlink/junction和固定清单的自哈希排除。临时测试11项保持只读，源/原件/清单字节都前后对照；本轮不执行恢复。

将来仅在用户明确要求撤G5时运行 `node dev/scripts/verify-g5-rollback.mjs --apply`。完整预检后，只恢复发生G5变化的登记原件并删除登记G5新增源码/脚本；不reset/clean、不递归删除目录、不碰其他未跟踪资料。G5阶段证据目录和交付包保留，不删除before/恢复目录或旧拒删资料。后续修改造成SHA不匹配时拒绝执行，先人工审查差异，不能强制覆盖。

源码恢复与设备恢复分开。用户已在原对话明确批准指定MuMu的G5候选及同签名同身份、仅含G5视觉修复的后续包，范围见[许可方案](../device/permission-plan.md)及[验收记录](../acceptance.md)。实际设备备份与验收尚未完成；设备备份必须从安装前真实状态获取，并精确恢复获准的font_scale/ui_mode/端口与本次UI临时文件。保留G4 e34b实物包、原账号/Room和G1–G4成果，不卸载/pm clear或删除MuMu镜像。任何工作区外恢复须在明确许可范围内执行。
