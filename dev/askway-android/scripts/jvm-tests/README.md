# JVM音频播放器生命周期检查

常规JVM运行器将正式 `AudioPlayer.kt`、`PlaybackSequence.kt` 与 `stubs/` 中的Java平台替身一起编译。测试控制初始化回调、播放开始回调和主Handler时钟，执行实际的超时、取消、请求代次、状态切换与清理逻辑。

这些测试位于应用源码目录之外，单独运行；产物留在测试工作目录。Android TTS绑定、系统音频、MP3解码与设备生命周期在目标设备验证。缺失音频资源的夹具用于触发TTS回退。

在 `askway-android/` 中使用已有JDK与依赖缓存运行：

```powershell
./scripts/run-pure-jvm-tests.ps1 -RunName tts-check
```

可通过 `-JavaExecutable` 和 `-ReadOnlyDependencyRoot` 指定已有环境。编译产物、临时文件、Java用户目录和日志均位于本工程 `.agent_tmp/pure-jvm-tests/<RunName>/`。
