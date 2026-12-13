> 2026-11-21分享范围更新：用户明确要求当前所有结果产物push到`feat/mobile-ui-0.4.1`；本次提交G6规划和已有交付APK，不启动G6实施。原规划中的分享限制由本次明确授权覆盖，私有配置/数据/令牌限制保持。

# AskWay G6 可复现交付与受控演示 Implementation Plan

> **For agentic workers:** 使用 `superpowers:executing-plans` 按 T0–T7 执行，以复选框追踪；需要独立审查时只分派无共享写入的核查。本轮用户只要求规划，尚未启动实施 Goal。

**Goal:** 在已完成的 G1–G5 与019验收包基础上，交付准确的新手入口、工作区内独立源码复现、新的隔离 HTTP 演示证据，以及可直接用于课程演示和团队评审的本地资料。

**Architecture:** 复用 HANDOFF 和已有构建/验证/启动流程，以小型路径模块统一显式工作区、临时目录与证据目录。通过固定提交的源码 archive 加明确 G6 覆盖清单建立独立副本，复制已有依赖后新构建，用隔离数据库和 local provider 演示，不依赖原机器旧 dist 或业务数据。

**Tech Stack:** 已有 Node22、TypeScript/Express/SQLite、React18/Vite/MUI、PowerShell；Android Kotlin/XML、Room、已有地图SDK，JDK21/Gradle8.5/AGP8.3.2、SDK34/minSdk24 保持原样。

**Spec:** [G6设计与验收要求](../specs/2026-11-20-askway-g6-design.md)。原业务范围见 [原提示词](2026-11-05-askway-upgrade-original.md)，当前完成事实见 [HANDOFF](../../../../HANDOFF.md) 与 [G5完成记录](../../typography-polish-2026-11-10/G5完成记录-2026-11-20.md)。

## Global Constraints

- 所有创建、修改、删除、缓存、临时文件与输出仅在 `D:\AAA大三上\软件工程` 内；工作区外只读。
- 不写 `C:\Windows`、`C:\Program Files`、`C:\ProgramData`、`C:\Users\*\AppData`、系统 TEMP/TMP、注册表、系统环境变量、全局配置、服务或计划任务。
- 临时文件放 `.agent_tmp/askway-g6/`，缓存放 `.agent_cache/askway-g6/`；不复用或清理 G1–G5 恢复目录和曾被拒绝删除的目录。
- 只使用已有 Node22、JDK21、Gradle8.5、SDK34/minSdk24 与已有依赖；不默认安装、下载、更新 SDK 或执行包管理器。缺少工具时记录精确缺项；确需工作区外写入时按用户 AGENTS.md 第5条说明具体命令、路径、原因、大小/时长、清理方法并取得明确许可。
- 缺工具、越界、路径穿越、junction/符号链接、证据目录复用、端口占用均在相应写入或启动前失败；不为了完成而放宽保护。
- 高德原始字段、完整 URL、轨迹、Token、密码、数据库、配置、签名密钥、原始设备响应不纳入共享资料或 Git；只保留必要脱敏事实。
- 不改保存 proof、幂等、账号归属、迁移语义、签名身份、版本号规则；Android 标准/JVM 分别计数，不相加。
- 019 继续作为已验收 debug 包；G6 不默认生成 release，也不使用旧双变体 `package-delivery.mjs` 混打包旧 release。
- 本阶段交付本地审阅稿；commit/push、向其他人或聊天发消息、创建 PR、合并 main、发布、外部分发和设备安装不由本规划自动授权。

---

## 1. 接手事实与本阶段价值

### 1.1 G5 已关闭，原升级已结束

2026-11-20 20:04 香港时间，G5 完成记录为 `complete`、`goalComplete=true`、`fullUpgrade=true`、`remaining=[]`。用户已明确要求“直接标记G5完成即可”，并对019的地图/大字体/输入及播放连续性三批人工验收回复“没问题”。完整 A7 定量、物理 GPS/触屏、API34+、instrumentation、真实 IME 与设备 SHA 新读回的未执行范围继续保留，不能重新设置为旧阶段关闭门槛。

Git 交接也已经完成：`ae32599` 保存 G1–G5，当前 HEAD `cfb0f8e6d996693a888734904e5199e9eeaff5d3`，分支 `feat/mobile-ui-0.4.1`。规划前工作树干净，人工 PR 评审与 main 合并未执行。G6 是用户本轮请求后的新交付规划，不是原路线图漏掉的业务阶段。

本轮只读重新核对：G5清单195文件、019构建输入193文件均无差异；候选019与accepted实际哈希一致。核查见 [readiness](2026-11-20-askway-g6-readiness.json)。本轮没有执行安装、构建、产品测试、服务启动或设备操作。

### 1.2 交付基线

| 项目 | 当前基线 | 使用方式 |
|---|---|---|
| Node / Android工具链 | Node22；JDK21、Gradle8.5、AGP8.3.2、SDK34/minSdk24 | 使用已有安装；不由G6下载或升级 |
| 服务端 / 规则 / Web | 431 / 72 / 342 | 11/20归档；G6主机改动后取新执行证据 |
| Android标准 / 独立JVM | 483（56 suites）/ 504 | 11/20归档；不相加，不冒称G6新设备验收 |
| 主机入口 | 23个均通过 | 11/20归档；新增路径测试单独计数 |
| 当前APK | `com.askway.app`，0.4.2/code7，48,072,155字节 | 019已获用户人工验收；继续引用原包 |
| APK SHA256 | `a57afd7cad6792074192d7b20a29fa35b9579625bc6554257a311710ab8735a3` | 实际文件重算；不同签名重建不保证相同SHA |
| 三端版本 | server/Web 0.4.0，Android 0.4.2 | 健康接口按server版本核对，不统一改版本 |

### 1.3 真实缺口

| 位置（实施时按符号重新定位） | 当前事实 | 本阶段处理 |
|---|---|---|
| 根 `README.md:9、27` | 新手入口和“当前包”仍指旧资料 | 统一当前入口到 HANDOFF、019和G6资料 |
| `dev/组员共创指南.md:25–34` | 启动没先构建，没显式选择已有Node | 用实际可执行的新步骤替换当前快捷入口 |
| 同文件 `:112–124、164` | 通用步骤绑原机，计数和试用记录仍旧 | 保留原机说明；更新新手流程与当前基线 |
| `verify-workspace.mjs:8–11` | 工作区隐式，临时名只允许G3/G4/G5 | 增加显式工作区与G6命名，保留路径保护 |
| `start-local.ps1:3、7–9` | Node默认路径与临时目录绑原机 | 保留NodePath，新增显式输出路径并前置验证 |
| `verify-local-workflow.mjs:10–14` | scratch/Powershell绑原机；已有证据保护较弱 | 复用原HTTP流程，统一边界并拒绝复用证据 |
| `build-all.mjs:8、12` | 构建临时输出隐式放父工作区 | 接收显式工作区；继续直调已安装tsc/Vite |
| Git交接验证 | 是原目录构建和暂存扫描 | 增加工作区内独立源码副本的新启动证据 |

## 2. 执行顺序与交付目录

T0冻结 → T1入口文档 → T2路径与运行时 → T3独立副本 → T4新构建/隔离HTTP → T5演示资料 → T6回归与评审资料 → T7最终交付。依赖这些结果的工作顺序执行；只读审查可并行。

所有以下相对路径以 Git 根 `D:\AAA大三上\软件工程\问途立项` 为基准：

| 路径 | 责任 |
|---|---|
| `dev/docs/reproducible-delivery-2026-11-20/contract.md` | 接手事实、范围和本阶段验收契约 |
| 同目录 `progress.md` / `REPORT.md` / `acceptance.md` | 进展、根因、实际命令与结果、编号验收 |
| 同目录 `baseline/` / `reproduction/` / `delivery/` | 脱敏基线、源码覆盖清单、依赖来源、构建/HTTP摘要、交付与恢复元数据 |
| 同目录 `DEMO.md` / `TRIAL-FEEDBACK.md` / `TROUBLESHOOTING.md` | 可直接使用的演示、试用反馈和故障应对 |
| 同目录 `review/PR-DRAFT.md` | 尚未发送的本地审阅稿 |
| `.agent_tmp/askway-g6/`（在工作区根） | 原件、源码副本、私有日志、隔离DB、运行清理登记 |
| `.agent_cache/askway-g6/`（在工作区根） | 明确复制的已有依赖；不缓存未知下载 |

共享目录只放脱敏元数据；完整运行日志、响应、临时库或配置放工作区临时区并保持不入Git。后续回退清单保存原件SHA和G6写后SHA，不能靠整轮 `revert ae32599` 撤G6。

## 3. 路径、运行时与证据接口

### 3.1 JS路径接口

新增 `dev/scripts/workspace-paths.mjs`，不在 import 时 mkdir、启动进程或读数据库：

```js
assertWorkspaceTarget(workspaceRoot, targetPath, { mustBeNew = false } = {})
  // 返回已校验的绝对路径；越界、链接、重复目标抛Error；不创建/删除目标。

resolveWorkspaceLayout({
  projectRoot,       // 必填：当前副本的dev目录
  workspaceRoot,     // 显式值优先；省略保持现有父工作区约定
  runName,           // 必填：[a-z0-9][a-z0-9-]*
  evidenceDir,       // 相对projectRoot，沿用ASKWAY_EVIDENCE_DIR
  temporaryDir      // 相对workspaceRoot，沿用ASKWAY_VERIFICATION_TMP
})
  // 返回{ projectRoot, workspaceRoot, tempRoot, evidenceRoot }。
```

`resolveWorkspaceLayout` 的默认新证据目录为 `docs/reproducible-delivery-2026-11-20/verification/<runName>`，默认临时目录为 `.agent_tmp/askway-g6/verification-<runName>`。自定义临时目录只接受 `.agent_tmp/askway-g[3456]/verification-[a-z0-9-]+`；禁止 before/recovery、穿越和尾斜杠。新运行的证据目录与临时目录必须不存在，校验完成后由调用者创建。

下面给出完整的路径边界最小实现，现有脚本中的同类保护可以迁入，不能只保留字符串 startsWith：

```js
import { existsSync, lstatSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';

const escapes = value => value === '..' || value.startsWith('..' + sep) || isAbsolute(value);

function statIfPresent(target) {
  try { return lstatSync(target); }
  catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  }
}

export function assertWorkspaceTarget(workspaceRoot, targetPath, { mustBeNew = false } = {}) {
  const workspace = resolve(workspaceRoot);
  if (!existsSync(workspace) || !lstatSync(workspace).isDirectory() || lstatSync(workspace).isSymbolicLink()) {
    throw new Error('Workspace must be an existing ordinary directory');
  }
  const target = resolve(workspace, targetPath);
  const distance = relative(workspace, target);
  if (!distance || escapes(distance)) throw new Error('Output must be a child of workspace');
  const realWorkspace = realpathSync(workspace);
  for (let ancestor = target; relative(workspace, ancestor) !== ''; ancestor = dirname(ancestor)) {
    if (escapes(relative(workspace, ancestor))) throw new Error('Invalid output ancestor');
    const stat = statIfPresent(ancestor);
    if (stat) {
      if (stat.isSymbolicLink()) throw new Error('Linked output is forbidden');
      if (escapes(relative(realWorkspace, realpathSync(ancestor)))) throw new Error('Resolved output escaped workspace');
    }
  }
  if (mustBeNew && statIfPresent(target)) throw new Error('Choose a new output name');
  return target;
}

export function resolveWorkspaceLayout({ projectRoot, workspaceRoot, runName, evidenceDir, temporaryDir }) {
  const project = resolve(projectRoot);
  const workspace = resolve(workspaceRoot ?? resolve(project, '../..'));
  if (!/^[a-z0-9][a-z0-9-]*$/.test(runName ?? '')) throw new Error('Invalid run name');
  assertWorkspaceTarget(workspace, project);
  const temp = temporaryDir ?? `.agent_tmp/askway-g6/verification-${runName}`;
  if (!/^\.agent_tmp[\\/]askway-g[3456][\\/]verification-[a-z0-9-]+$/i.test(temp)) {
    throw new Error('Custom temporary output must be an isolated verification directory');
  }
  const evidence = resolve(project, evidenceDir ?? `docs/reproducible-delivery-2026-11-20/verification/${runName}`);
  return {
    projectRoot: project, workspaceRoot: workspace,
    tempRoot: assertWorkspaceTarget(workspace, temp, { mustBeNew: true }),
    evidenceRoot: assertWorkspaceTarget(project, evidence, { mustBeNew: true }),
  };
}
```

最终实现还需在各 mkdir/cleanup 前重复检查必要祖先，避免运行中路径变成链接。清理仅针对本次创建且登记的精确路径；不得把通用用户输入直接传给 recursive rm。

### 3.2 环境和PowerShell契约

| 输入 | 契约 |
|---|---|
| `ASKWAY_WORKSPACE_ROOT`（新增） | 当前授权工作区绝对路径；从新源码副本运行也显式传同一根 |
| `ASKWAY_RUN_NAME`（新增） | 唯一小写运行标签，例如 `repro-host-001` / `repro-local-001` |
| `ASKWAY_EVIDENCE_DIR`（已有） | 相对当前副本dev目录；新目录，不覆盖旧verification.json |
| `ASKWAY_VERIFICATION_TMP`（已有） | 仅verify-workspace的自定义verification目录，新增G6合法名 |
| `ASKWAY_PWSH`（已有） | 已存在PowerShell可执行文件；缺失时停止，不安装 |
| `start-local.ps1 -NodePath`（已有） | 显式已有Node22；允许原调用，但通用指南必须传入 |
| `-WorkspaceRoot` / `-TemporaryRoot`（新增） | 工作区和绝对临时路径；默认可保持原目录，显式值必须经过边界/链接校验 |

`start-local.ps1` 在任何 mkdir 前解析 NodePath、检查可执行文件和Node主版本22、校验目标路径。新增进程级 `PSModuleAnalysisCachePath`、`DOTNET_CLI_HOME` 如使用均指向本次临时区，并在finally恢复。不要使用系统/用户级 SetEnvironmentVariable。

`build-all.mjs` 用 `ASKWAY_WORKSPACE_ROOT` 定位输出，使用路径边界模块；有runName时临时输出用 `.agent_tmp/askway-g6/build-<runName>`。继续直接调用当前Node的tsc和Vite，不执行npm。

`verify-local-workflow.mjs` 继续复用 `requireFreePort`、`launch`、`waitUntilReady`、`request` 和 `stopChildren`。其临时目录用 `.agent_tmp/askway-g6/verification-local-<runName>`，证据目录由同一契约管理；PowerShell显式传 `-NodePath process.execPath`、`-WorkspaceRoot`、`-TemporaryRoot scratch`。保留3000/5173，不为此扩展Vite/API端口协议。

## 4. T0–T7 分步实施

### T0：冻结已完成基线与本阶段原件

**Files:** Read `HANDOFF.md`、G5完成JSON、195清单、019 build-binding、交接verification/summary；Create 本阶段contract/progress/baseline与工作区`.agent_tmp/askway-g6/before/`原件清单。

**Interfaces:** 消费当前HEAD/实际APK/旧完成决定；产出G6允许修改路径、原件SHA、依赖只读来源与运行记录。后续任务不能用fa29d3f或pre-G5作为起点。

- [ ] **T0.1 核对Git与完成状态。** 在Git根运行下面只读命令，结构化读取完成JSON的status/fullUpgrade/remaining；若HEAD因本轮规划后的合法提交变化，记录实际提交和差异，不能直接回退。

```powershell
git --no-optional-locks status --short
git --no-optional-locks rev-parse HEAD
git --no-optional-locks log -3 --oneline
Get-Content -LiteralPath 'dev/docs/typography-polish-2026-11-10/delivery/goal-completion.json' -Raw
```

- [ ] **T0.2 重算195清单、193输入和两个APK。** source-delta路径相对Git根，build-binding.inputs路径相对dev；分别逐项Get-FileHash，记录缺文件/不一致；实际包SHA必须与第1节匹配。历史195清单的baseline文字不作为当前未提交状态判断。
- [ ] **T0.3 创建G6写入登记。** 先检查绝对目标位于工作区且无reparse祖先；只备份本计划涉及的已有文件，记录不存在的新文件，原件写入before/files。预存其他用户改动的hash；不复制业务库/密钥，也不清理旧目录。
- [ ] **T0.4 清点已有依赖与空间。** 仅读当前Node22/PowerShell位置、两个node_modules、已有缓存和可用磁盘，记录依赖目录大小与package-lock SHA；存在普通复制入口才进入T3。不得因缺项自动npm ci、安装SDK或下载浏览器。
- [ ] **T0.5 写contract与progress。** 固定G6-01–14、证据“归档/新执行/人工/未执行”四类状态、预期输出列表；记录原进程和端口但不操作它们。交付可验证的接手基线。

### T1：统一当前交付和新手入口

**Files:** Modify 根 `README.md`、`HANDOFF.md`、`dev/README.md`、`dev/组员共创指南.md`；Read CONTRIBUTING与G5完成记录。

**Interfaces:** 消费T0实际状态与019；产出一个当前入口，所有通用步骤引用HANDOFF或同一段实际命令。旧阶段记录仍只证明旧时间点。

- [ ] **T1.1 修根README当前入口。** “从这里开始”加入HANDOFF；当前包改为019完成记录/交付元数据，旧route-upgrade入口标为历史。不要重写早期报告证明。
- [ ] **T1.2 修共创指南的启动步骤。** 改成从Git根选择已有Node、先构建server/Web、再开两个终端；TEMP/TMP与显式工作区在启动前设置。采用以下实际命令骨架：

```powershell
$g6Workspace = 'D:\AAA大三上\软件工程'
$g6Repository = Join-Path $g6Workspace '问途立项'
Set-Location -LiteralPath $g6Repository
$g6Node = (Get-Command node -CommandType Application | Select-Object -First 1).Source
& $g6Node --version
# 主版本必须22；若不是，选择另一处已有Node22，不能自动安装。
$env:ASKWAY_WORKSPACE_ROOT = $g6Workspace
$env:ASKWAY_RUN_NAME = 'manual-start-001'
$g6ManualRoot = Join-Path $g6Workspace '.agent_tmp/askway-g6/manual-start-001'
# 按路径模块校验目标和祖先后创建；两个终端使用同一隔离DB配置。
New-Item -ItemType Directory -Path $g6ManualRoot -Force | Out-Null
$env:TEMP = $g6ManualRoot
$env:TMP = $g6ManualRoot
$env:PSModuleAnalysisCachePath = Join-Path $g6ManualRoot 'powershell-module-cache'
$env:DOTNET_CLI_HOME = $g6ManualRoot
$env:NODE_DISABLE_COMPILE_CACHE = '1'
$env:DB_PATH = Join-Path $g6ManualRoot 'demo.db'
$env:MAP_PROVIDER = 'local'
$env:AMAP_WEB_KEY = ''
$env:LLM_API_KEY = ''
$env:LLM_BASE_URL = ''
$env:LLM_MODEL = ''
$env:LLM_FALLBACK_MODELS = ''
$env:JWT_SECRET = 'g6-disposable-local-demo-0123456789'
$env:VITE_AMAP_JS_KEY = ''
$env:VITE_AMAP_SECURITY_CODE = ''
& $g6Node dev/scripts/build-all.mjs server web
# 以下两行分在两个终端；两端都先设上述工作区、DB和local环境变量。
./dev/scripts/start-local.ps1 server -NodePath $g6Node -WorkspaceRoot $g6Workspace -TemporaryRoot (Join-Path $g6Workspace '.agent_tmp/askway-g6/server-manual-001')
./dev/scripts/start-local.ps1 web -NodePath $g6Node -WorkspaceRoot $g6Workspace -TemporaryRoot (Join-Path $g6Workspace '.agent_tmp/askway-g6/web-manual-001')
```

- [ ] **T1.3 修构建、版本和试用入口。** 用431/72/342/483/504并注明归档日期；Node22/SDK/JDK读既有位置。新机Android以HANDOFF的wrapper说明为参考，原机脚本标为原机离线入口；不把release构建列为G6必做。
- [ ] **T1.4 区分演示与正式数据。** 新手默认隔离演示；日常业务库启动单列，业务库备份/迁移不混进复现脚本。说明不同签名重建不能覆盖旧包或保证019 SHA；不要求新用户复制原密钥。
- [ ] **T1.5 检查链接与工作目录。** 本次新增链接全部可解析；代码框标明Git根与各端目录。原 `dev/package.json` 不存在，不编造聚合npm命令。文档可单独评审通过后进入T2。

### T2：工作区路径与缺工具保护

**Files:** Create `dev/scripts/workspace-paths.mjs`、`workspace-paths.test.mjs`；Modify `verify-workspace.mjs`、`verification-paths.test.mjs`、`build-all.mjs`、`verify-local-workflow.mjs`、`start-local.ps1`。

**Interfaces:** 实现第3节两个导出函数与环境/参数契约；调用者消费已验证路径后才能mkdir/启动。保留旧G3–G5目录和全部禁止恢复路径的负例。

- [ ] **T2.1 先写边界测试并确认失败。** 测试临时目录从明确工作区生成，禁用os.tmpdir。下面测试应因新模块尚不存在而失败；其后按第3节实现模块：

```js
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, unlinkSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertWorkspaceTarget, resolveWorkspaceLayout } from './workspace-paths.mjs';

const project = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const authorized = resolve(process.env.ASKWAY_WORKSPACE_ROOT ?? resolve(project, '../..'));
const parent = assertWorkspaceTarget(authorized, '.agent_tmp/askway-g6/path-tests');
mkdirSync(parent, { recursive: true });
const own = mkdtempSync(join(parent, 'run-'));
const uniqueRun = 'relocated-' + basename(own).toLowerCase();
const copiedProject = join(own, '移位源码', 'AskWay', 'dev');
mkdirSync(copiedProject, { recursive: true });
after(() => rmSync(assertWorkspaceTarget(authorized, own), { recursive: true, force: true }));

test('relocated source uses the explicit authorized workspace', () => {
  const layout = resolveWorkspaceLayout({ projectRoot: copiedProject, workspaceRoot: authorized, runName: uniqueRun });
  assert.equal(layout.workspaceRoot, authorized);
  assert.equal(layout.tempRoot, join(authorized, `.agent_tmp/askway-g6/verification-${uniqueRun}`));
  assert.ok(layout.evidenceRoot.startsWith(copiedProject));
  assert.equal(existsSync(layout.tempRoot), false);
  assert.equal(existsSync(layout.evidenceRoot), false);
});
test('rejects siblings and workspace itself without creating output', () => {
  const sibling = resolve(own, '../outside');
  assert.throws(() => assertWorkspaceTarget(own, sibling));
  assert.throws(() => assertWorkspaceTarget(own, own));
  assert.equal(existsSync(sibling), false);
});
test('preserves existing evidence and rejects a recovery path', () => {
  const evidence = join(copiedProject, 'existing-evidence');
  mkdirSync(evidence);
  assert.throws(() => resolveWorkspaceLayout({ projectRoot: copiedProject, workspaceRoot: authorized, runName: 'reuse-001', evidenceDir: evidence }));
  assert.throws(() => resolveWorkspaceLayout({ projectRoot: copiedProject, workspaceRoot: authorized, runName: 'bad-001', temporaryDir: '.agent_tmp/askway-g6/verification-safe/../before' }));
  assert.equal(existsSync(evidence), true);
});
test('rejects a dangling junction before creating its target', () => {
  const missing = join(own, 'not-created-target');
  const linked = join(own, 'dangling-link');
  symlinkSync(missing, linked, 'junction');
  try {
    assert.throws(() => assertWorkspaceTarget(authorized, linked));
    assert.equal(existsSync(missing), false);
  } finally {
    unlinkSync(linked);
  }
});
```

Run：`& $g6Node --test dev/scripts/workspace-paths.test.mjs`。保留失败输出后实现，运行转绿。

- [ ] **T2.2 实现路径模块。** 按第3节最小实现和现有junction保护，处理Windows大小写、跨盘、中文/空格路径、已有祖先和新目标；import没有写入副作用。
- [ ] **T2.3 适配三个JS入口。** `verify-workspace`新增G6名；`build-all`显式定位临时根；`verify-local-workflow`使用新独立目录，保留原流程函数和CLI。不要复制整套HTTP runner，也不另造业务服务。
- [ ] **T2.4 适配PowerShell启动。** 参数块新增WorkspaceRoot/TemporaryRoot，检查Node版本和路径后创建输出；将子进程TMP/模块缓存限制在该目录并finally恢复。通用指南使用显式NodePath；不偷偷探测安装器。
- [ ] **T2.5 更新已有路径测试入口。** 原VM测试截取verify-workspace源码前缀，抽模块后要改为调用真正导出的校验函数或真实CLI负例，保持G3/G4/G5的正例和before/recovery/穿越/junction/旧输出负例。加入G6正例，不把测试删掉以“适配”。
- [ ] **T2.6 补缺工具和链接负例。** 在own目录创建junction仅指向同一own内普通目标，验证可写目标仍拒绝链接；CLI传一个own内不存在的NodePath，断言非零退出且TemporaryRoot未生成。两者的环境PSModuleAnalysisCachePath/DOTNET_CLI_HOME/TEMP/TMP均在own内，测试只清理自身目录。
- [ ] **T2.7 运行相关测试并审差异。** `workspace-paths.test.mjs`、`verification-paths.test.mjs`均通过；真实CLI缺工具拒绝通过。只保留必要路径改动，没有三端业务/SDK/签名变化。T2交付路径单元可独立审核。

### T3：建立独立源码副本与来源清单

**Files:** Create 工作区 `.agent_tmp/askway-g6/repro-001/`；Create 本阶段 `reproduction/source-manifest.json`、`dependency-inventory.json`；Read 当前Git与现有两端node_modules。

**Interfaces:** 消费T0固定提交和T1/T2允许变动；产出独立源码、每个覆盖文件SHA、依赖来源/lock SHA、明确工作区根。不得使用原dist/原业务库让启动假通过。

- [ ] **T3.1 先设置进程级临时区。** 将TEMP/TMP、npm_config_cache、PSModuleAnalysisCachePath、DOTNET_CLI_HOME、NODE_DISABLE_COMPILE_CACHE都限制在当前工作区，保存原值以供finally恢复。npm缓存设置只是防御设置，不代表运行npm。
- [ ] **T3.2 从实际提交归档到新路径。** 目标必须不存在、绝对路径在工作区、无reparse祖先；验证后执行以下离线命令，不触发git网络或凭据助手：

```powershell
$g6ReproRoot = Join-Path $g6Workspace '.agent_tmp/askway-g6/repro-001'
# 校验目标与祖先且确认不存在后创建；不对已有目录递归删除。
New-Item -ItemType Directory -Path $g6ReproRoot | Out-Null
$g6Archive = Join-Path $g6ReproRoot 'baseline-source.zip'
$g6Copy = Join-Path $g6ReproRoot 'AskWay'
$g6SourceHead = (& git --no-optional-locks rev-parse HEAD).Trim()
git archive --format=zip --output=$g6Archive $g6SourceHead
if ($LASTEXITCODE -ne 0) { throw 'Source archive failed' }
Expand-Archive -LiteralPath $g6Archive -DestinationPath $g6Copy
```

- [ ] **T3.3 显式覆盖G6变动。** 仅复制T0登记且审查过的当前G6文件：四份入口文档、T2七个脚本/测试、G6指南/设计和当前阶段脱敏资料。每个path验证落在副本内，记录before/after SHA与“新增/修改”；禁止整目录覆盖当前工作树或复制全部untracked。覆盖后的来源是“HEAD + manifest”，不能声称纯HEAD。
- [ ] **T3.4 复制已有依赖。** 只复制 `dev/askway-server/node_modules` 与 `dev/askway-web/node_modules` 到副本对应位置；先拒绝会把写入引向其他目录的reparse条目，普通文件复制不创建junction。记录源位置、实际大小、package-lock SHA和关键本机native模块；不运行包管理器、不复制旧dist/build/config/db/keystore/运行证据。
- [ ] **T3.5 建演示配置并确认空白状态。** 配置只放副本或scratch，Key为空、MAP_PROVIDER=local，LLM禁用；DB_PATH指向新临时库。副本server/dist/app.js在新构建前应不存在，原业务库和账号不可出现在副本；Web没有原JS Key或security code。
- [ ] **T3.6 完成source-manifest。** 记录sourceHead、Git基线、overlay列表与SHA、archiveSHA、依赖来源、隔离路径和`scope=relocated-source-with-copied-existing-dependencies`。这不是新机器或fresh npm ci证明；T3交付可复查的来源。

### T4：新构建、隔离HTTP与RouteStop演示

**Files:** Modify `dev/scripts/verify-local-workflow.mjs`（仅增加当前契约检查）；Read `dev/fixtures/route-stops.json`；Create 本阶段新构建与HTTP脱敏结果。

**Interfaces:** 复用现有HTTP接口 `/api/health`、`/api/auth/register`、`/api/condition`、`/api/condition/confirm`、`/api/plan/generate`、`/api/trips/save`、`/api/trips/:id`。Token只留内存；对原保存review流程先确认后落版本，不跳过proof/reviewToken。

- [ ] **T4.1 先做端口与路径预检。** 3000/5173被占用则失败并记录，不向旧服务发测试请求、不结束旧进程；使用新runName及不存在的证据目录。
- [ ] **T4.2 在独立副本运行主机验证。** 主机验证会新构建server/Web并执行原测试，不能仅运行旧dist。命令如下，输出位于副本dev及当前工作区临时区：

```powershell
Set-Location -LiteralPath $g6Copy
$env:ASKWAY_WORKSPACE_ROOT = $g6Workspace
$env:ASKWAY_RUN_NAME = 'repro-host-001'
$env:ASKWAY_VERIFICATION_TMP = '.agent_tmp/askway-g6/verification-repro-host-001'
$env:ASKWAY_EVIDENCE_DIR = 'docs/reproducible-delivery-2026-11-20/verification/repro-host-001'
& $g6Node dev/scripts/verify-workspace.mjs
if ($LASTEXITCODE -ne 0) { throw 'Relocated host verification failed' }
```

- [ ] **T4.3 运行真实本机启动流程。** 显式已有PowerShell路径；另用 `repro-local-001` 和新的evidenceDir，再运行 `& $g6Node dev/scripts/verify-local-workflow.mjs`。该脚本必须先设置DB_PATH/env，再import数据库/seed；校验新子进程输出和health，验证Web HTML及代理。不得拿已有服务health代替新启动。
- [ ] **T4.4 扩展现有HTTP演示到当前RouteStop契约。** 使用 `dev/fixtures/route-stops.json` 的 `web-two`（四锚点、两途经、用户停留15分钟），保留原流程检查后逐模式执行以下实际片段；复用已有 `request()` 和catalog变量，不引入生产造数：

在原脚本fs import中加入`readFileSync`。实现后将变更的`verify-local-workflow.mjs`重新显式复制到副本，更新source-manifest.overlay的SHA，核对原脚本SHA=副本脚本SHA，再用新runName重新运行T4.3。每份最终HTTP证据必须登记该执行脚本SHA和manifest关联；T4.3首次旧片段的结果不证明新三模式检查已运行。后续其他脚本变动同样先同步、更新manifest、核对SHA，再新标签复验。

```js
const fixture = JSON.parse(readFileSync(resolve(project, 'fixtures/route-stops.json'), 'utf8'));
const selected = structuredClone(fixture.cases.find(item => item.id === 'web-two').routeStops);
assert.equal(selected.length, 4);
assert.equal(selected.reduce((sum, stop) => sum + (stop.stayMinutes ?? 0), 0), 15);
for (const mode of ['MANUAL', 'AUTO', 'MIXED']) {
  await request('/api/condition', { method: 'PATCH', body: {
    routeStops: selected, waypointMode: mode, tripDate: '2026-11-20', departTime: '08:00',
    durationLimit: 900, partySize: 1, budgetAmount: 99999, budgetScope: 'PER_GROUP',
    walkLimit: 100000, allowedModes: ['WALK'], mustVisit: [],
    avoidVisit: attractions.items.map(item => item.attractionId), petNeed: false,
  } });
  await request('/api/condition/confirm', { method: 'POST', body: {} });
  const plan = await request('/api/plan/generate', { method: 'POST', body: {} });
  assert.equal(plan.validation.passed, true);
  assert.equal(plan.waypointMode, mode);
  assert.deepEqual(plan.routeStops, selected);
  const first = await request('/api/trips/save', { method: 'POST', body: { planReceipt: plan.planReceipt } });
  assert.ok(['SAVED', 'REVIEW_REQUIRED'].includes(first.status));
  const accepted = first.status === 'REVIEW_REQUIRED' ? { reviewToken: first.reviewToken } : { planReceipt: plan.planReceipt };
  const saved = first.status === 'REVIEW_REQUIRED' ? await request('/api/trips/save', { method: 'POST', body: accepted }) : first;
  assert.equal(saved.status, 'SAVED');
  const reopened = await request(`/api/trips/${encodeURIComponent(saved.versionId)}`, { base: 'http://127.0.0.1:3000' });
  assert.deepEqual(reopened.routeStops, selected);
  assert.equal(reopened.waypointMode, mode);
  assert.equal(reopened.stayEvents.reduce((sum, event) => sum + event.stayMinutes, 0), 15);
  const repeated = await request('/api/trips/save', { method: 'POST', body: accepted });
  assert.equal(repeated.created, false);
  assert.equal(repeated.versionId, saved.versionId);
  passed('isolated route-stop save and reread', { mode, points: 4, waypoints: 2, userStayMinutes: 15 });
}
```

`dev/askway-server/src/modules/content/routes.ts` 的景点列表data为`{total,items}`，item带`attractionId`，上述catalog取值已按真实代码核对。约束与`route-stops-save.test.mjs`的真实保存场景一致；AUTO在排除全部库内景点时合法返回0建议，不强造推荐。新HTTP检查只证明模式和用户事实保存，不冒称推荐UI或Android离线新验收。

- [ ] **T4.5 验证拒绝/收尾。** 新进程启动失败、已有端口、既有证据目录分别明确退出；不记录凭据/响应全文。成功或失败均finally关闭本脚本创建的进程树，确认退出后只删自己的scratch；收尾失败保留诊断并报失败。
- [ ] **T4.6 归档新证据。** 保留实际Node版本、开始/结束、退出码、计数、source-manifest关联、DB隔离与cleanup结果；生成脱敏reproduction摘要。原业务库无改动，主机431/72/342地板满足；T4可独立审查。

### T5：演示手册、试用反馈与故障应对

**Files:** Create 本阶段 `DEMO.md`、`TRIAL-FEEDBACK.md`、`TROUBLESHOOTING.md`；Read 已接受019说明、HANDOFF和本次HTTP结果。

**Interfaces:** 消费真实复现及既有人工验收；产出操作者无需聊天上下文即可使用的步骤。每步有前置条件、可见结果、数据范围和失败动作，不把“准备好”填写成“本次通过”。

- [ ] **T5.1 写10分钟演示顺序。** 用下面顺序写具体按钮/页面路径、预期变化与恢复动作；Web/Android差异分别说明，不默认重跑完整旧矩阵：

| 时段 | 演示内容 | 可观察结果与证据状态 |
|---|---|---|
| 0–2分 | 环境检查、隔离启动、health与Web打开 | 本次新HTTP结果；local数据身份可解释 |
| 2–4分 | 起点/途经/终点、顺序与停留；生成 | RouteStop HTTP已执行；真实UI排练若未做写已准备 |
| 4–6分 | MANUAL/AUTO/MIXED、建议预览/采用/撤销/忽略 | 019已有验收与操作说明；本地0建议合法，不编造在线推荐 |
| 6–8分 | 保存、重读、Android历史/离线执行入口 | 本次HTTP保存已执行；Android使用已有019人工/历史证据范围 |
| 8–10分 | POI、轻提醒开关、字号/浅深主题、长内容 | 区分真实在线/受控/既有人工结果；不把physical NOT RUN改PASS |

- [ ] **T5.2 写演示数据准备。** 测试日期、四锚点15分钟样例、隔离账户与复位方法；只说明在独立库创建数据，不分发业务库/Token/个人轨迹。Android若需新安装或改设备，作为可选动作待相应授权；本G6关闭无需新设备操作。
- [ ] **T5.3 写三类故障路径。** 工具缺失→选择已有工具或记录缺项；地图/在线服务不可用→说明local/Canvas降级范围并继续保存演示；端口占用→停止本次启动、改用空闲环境后重跑新标签，不能结束他人服务。
- [ ] **T5.4 写反馈模板。** 必填版本/包SHA、环境、复现步骤、预期/实际、严重级、发生频率、脱敏证据位置；不询问密码、Token或轨迹。建议使用P0数据损失/隐私、P1主流程受阻、P2局部问题、P3文案四级，反馈未收到不填通过。
- [ ] **T5.5 核对手册和状态。** 每一步均能追溯本次结果、旧验收或“已准备/未执行”；保留physical/SDK/IME限制。课程汇报PPT/视频/外部分发不是本任务交付，不自行生成额外大附件。

### T6：回归、019绑定与本地评审资料

**Files:** Create 本阶段 `delivery/artifacts.json`、`source-delta.json`、`rollback.md`、`review/PR-DRAFT.md`；Read G5 build-binding和实际019；必要时Modify同一批G6脚本及文档修复。

**Interfaces:** 消费T2/T4新执行和T5手册；产出可审阅的本地资料，含当前提交与全部G6差异，不发送给其他人/聊天或GitHub。

- [ ] **T6.1 运行最终相关验证。** 新增路径测试、原verification-paths测试均通过；T4已在最终脚本字节下通过则不无故重复全套。若T4后修改运行脚本，先同步副本、更新overlay manifest并核对原件/副本/执行证据三者SHA一致，再重跑受影响的新标签测试。三端业务源码/Android193输入不变时，Android483/JVM504保留11/20归档，不写为G6新执行。
- [ ] **T6.2 绑定真实019与范围。** Get-FileHash核对019/accepted、读取现有包身份记录；artifacts列包路径、大小、SHA、版本、status=accepted_by_user和availability=git_branch_artifact。可引用原验收包，不需复制大APK。自己的新签名包另记，不替换019的接受记录。
- [ ] **T6.3 生成G6源码清单与恢复入口。** 列每个允许路径的pre-G6原件SHA和当前SHA、新文件身份；对未允许改动与193输入做复核。入口文档等属于195旧清单的合法G6变动在本清单解释，不改写G5历史清单。只撤G6时先核对写后SHA，存在用户新编辑则保留并报告，不覆盖。
- [ ] **T6.4 写本地PR-DRAFT。** 以“新手独立启动曾受原机路径与旧入口影响，现在可在工作区内复现”说明问题与结果；列新验证、旧Android范围、source overlay/已有依赖限制、019和恢复路径。按CONTRIBUTING写人工评审待办，不能把AI审查写成人工评审已完成。
- [ ] **T6.5 审共享内容。** 不纳入私有配置/DB/179份旧含Token原件/第三方包副本；019及现有交付APK已按2026-11-21用户明确授权入库，保留原SHA与接受记录。检查新共享资料与具体差异，不做覆盖整个历史目录的批量脱敏改写。所有资料准备好，不因未发PR或未合main阻塞本地交付。

### T7：最终验收、收尾与Goal完成

**Files:** Finalize 本阶段 `REPORT.md`、`acceptance.md`、`progress.md`、`delivery/summary.json`、`rollback.md`；Modify `dev/README.md` 和本阶段当前入口（如有最终结果变化）。

**Interfaces:** 消费T0–T6全部结果；产出明确完成状态与剩余可选项。application Goal只在当前任务确有运行Goal时更新，不新建其他Goal或改写原G5聊天。

- [ ] **T7.1 逐条填写G6-01–14。** 每条给实际结果和证据路径；新构建/HTTP必须PASS，手册准备可标READY并说明哪些UI未新执行。必要项失败不得填完成。
- [ ] **T7.2 完成REPORT。** 解释原机路径与旧入口问题、路径契约、独立副本来源、实际命令/退出码/计数、既有Android/物理限制、恢复方法；不把归档当新执行。
- [ ] **T7.3 复核身份与范围。** 193输入和019仍匹配；若有G6直接必要修复导致包输入变化，先建立新的独立候选与验证范围，不能继续绑定旧019。新增功能需求或发布目标留后续独立计划。
- [ ] **T7.4 安全清理本次资源。** 确认只关闭自己的进程；进程级环境恢复；删除临时区前逐个核对绝对路径、祖先与owned清单。保留最终源码manifest、原件和必要失败诊断；不执行任何G5 rollback --apply或外部清理。
- [ ] **T7.5 做最终文档和差异检查。** 新链接、JSON、任务编号、结果标签均一致；列git diff和新文件，预期变动外无差异。不得擅自commit/push/PR/merge/发布。
- [ ] **T7.6 交付并完成当前Goal。** T0–T7及G6-01–14都满足后才记G6 complete；若应用中确有本任务Goal，则调用完成状态工具并记录真实结果。报告本地复现与演示资料入口，并列团队人工PR/扩大设备/部署为可选下一步，不自动执行。

## 5. 验收矩阵

| 编号 | 验收结果 | 主要任务 |
|---|---|---|
| G6-01 | G5完成、当前HEAD/019/范围可复核 | T0 |
| G6-02 | 已有工具与显式工作区；写入均可定位 | T0/T2 |
| G6-03 | 越界、穿越、链接、旧证据、缺工具拒绝 | T2 |
| G6-04 | 独立副本无旧dist/库/私配；来源清楚 | T3 |
| G6-05 | 副本server/Web新构建；新431/72/342地板 | T4 |
| G6-06 | 新服务/health/HTML/代理；不误用旧端口 | T4 |
| G6-07 | 4锚点、2途经、15分钟、三模式保存重读/幂等 | T4 |
| G6-08 | 自建进程与scratch收尾，旧数据保持 | T4/T7 |
| G6-09 | 当前新手/取包/版本/试用入口一致 | T1 |
| G6-10 | 演示、反馈、故障手册可用，状态真实 | T5 |
| G6-11 | 实际019与manifest绑定，无混旧release | T6 |
| G6-12 | 本地评审稿齐备，人工/PR/发布状态真实 | T6 |
| G6-13 | 新脚本验证通过，193输入与新清单可复核 | T6/T7 |
| G6-14 | 报告/汇总/仅撤G6恢复齐备，本地交付完成 | T7 |

## 6. 许可与暂停边界

工作区内可逆的文档、源码副本、既有依赖复制、local测试和已验证缓存路径可继续执行，不反复询问是否继续。可能写工作区外、安装依赖/SDK/浏览器、设备安装/设置、远程提交/发布时，先把已授权的本地成果做成具体可审阅结果，再按实际需要请求许可；列命令、写入路径、原因、大小/时间和清理方式。既有授权只覆盖已批准的同一操作和载荷，019验收不自动授权新包安装。

缺工具或外部操作未获许可时，不执行依赖动作，继续独立文档与核查，记录恢复入口；不能拿未跑结果宣告完成。Goal状态工具的blocked条件以当前工具规则为准，不能首遇缺项就自动blocked或用预算理由complete。本阶段没有要求等待未来人工PR、收集新的物理矩阵或完成部署。

## 7. 规划自查和执行入口

执行前读设计、readiness、本计划和 [G6 Goal全文](2026-11-20-askway-goal-stage6.md)。实施者按任务记录复选框，独立代码审查只核对可审阅的实际结果。

本轮规划交付只包括上述规划文件和总指南当前入口更新。后续启动G6时重新读git/工具/端口和真实文件，不把本轮readiness当永久状态。
