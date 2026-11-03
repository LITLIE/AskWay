# 2026-11-03 提交前回归

使用现有工作区限定脚本，无安装或外部接口请求。服务端273、规则72、Web120、Android标准149、独立JVM164，全部通过。Android标准使用 -RerunTasks，31任务实际执行；两套Android测试有重合，不相加。

```powershell
$env:NODE_DISABLE_COMPILE_CACHE='1'
$env:ASKWAY_EVIDENCE_DIR='docs/route-upgrade-2026-10-31/pre-commit-2026-11-03'
node scripts/verify-workspace.mjs
pwsh -NoProfile -File scripts/build-android-workspace.ps1 -Task :app:testDebugUnitTest -RerunTasks
pwsh -NoProfile -File askway-android/scripts/run-pure-jvm-tests.ps1 -ReadOnlyDependencyRoot "D:/AAA大三上/软件工程/.agent_cache/askway-gradle/caches/modules-2/files-2.1" -JavaExecutable "C:/Program Files/Eclipse Adoptium/jdk-21.0.10.7-hotspot/bin/java.exe" -RunName precommit-20261103
```

JSON摘要入库，原始.log按仓库忽略规则留本机。真机核验由用户完成，见上级android/A7-device-verification.md。
