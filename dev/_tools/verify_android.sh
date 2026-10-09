#!/usr/bin/env bash
# 问途 AskWay — 安卓端模拟器端到端验证
#
# 前置：system-images;android-34;default;x86_64 已安装
# 作用：创建 AVD -> 启动模拟器 -> 安装 APK -> 启动后端 -> 运行 App -> 截图取证

set -u

export JAVA_HOME="C:/Program Files/Eclipse Adoptium/jdk-21.0.10.7-hotspot"
SDK="D:/AndroidSdk/Sdk"
ADB="$SDK/platform-tools/adb.exe"
EMU="$SDK/emulator/emulator.exe"
AVDMGR="$SDK/cmdline-tools/latest/bin/avdmanager.bat"
PROJ="D:/AAA大三上/软件工程/问途立项/开发"
APK="$PROJ/askway-android/app/build/outputs/apk/debug/app-debug.apk"
SHOT_DIR="$PROJ/_evidence"
AVD_NAME="askway_test"
IMAGE="system-images;android-34;default;x86_64"

mkdir -p "$SHOT_DIR"

echo "=============== 步骤 1/6 · 创建 AVD ==============="
if "$EMU" -list-avds 2>/dev/null | grep -q "^${AVD_NAME}$"; then
  echo "AVD ${AVD_NAME} 已存在，跳过创建"
else
  echo "no" | "$AVDMGR" create avd -n "$AVD_NAME" -k "$IMAGE" --force 2>&1 | tail -5
fi
"$EMU" -list-avds

echo ""
echo "=============== 步骤 2/6 · 启动模拟器 ==============="
"$EMU" -avd "$AVD_NAME" -no-snapshot -no-boot-anim -gpu swiftshader_indirect \
  > "$SHOT_DIR/emulator.log" 2>&1 &
EMU_PID=$!
echo "模拟器进程 PID=$EMU_PID，等待设备上线..."

"$ADB" wait-for-device
echo "设备已连接，等待系统启动完成（boot_completed）..."
for i in $(seq 1 120); do
  BOOT=$("$ADB" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r\n')
  if [ "$BOOT" = "1" ]; then
    echo "系统启动完成（等待 ${i}0 秒）"
    break
  fi
  sleep 10
done
"$ADB" devices

echo ""
echo "=============== 步骤 3/6 · 安装 APK ==============="
"$ADB" install -r "$APK" 2>&1 | tail -5
"$ADB" shell pm list packages 2>/dev/null | grep askway || echo "警告：未找到 com.askway.app"

echo ""
echo "=============== 步骤 4/6 · 启动后端 ==============="
cd "$PROJ/askway-server" || exit 1
export PATH="/d/AAA大三上/.node22shim:$PATH"
if curl -s --max-time 3 http://localhost:3000/api/health >/dev/null 2>&1; then
  echo "后端已在运行"
else
  node node_modules/tsx/dist/cli.mjs src/app.ts > "$SHOT_DIR/server.log" 2>&1 &
  echo "后端启动中 PID=$!"
  sleep 8
  curl -s --max-time 5 http://localhost:3000/api/health | head -c 300
  echo ""
fi

echo ""
echo "=============== 步骤 5/6 · 启动 App ==============="
"$ADB" shell am start -n com.askway.app/.MainActivity 2>&1 | tail -3
sleep 8
"$ADB" shell dumpsys activity activities 2>/dev/null | grep -i "askway" | head -3

echo ""
echo "=============== 步骤 6/6 · 截图取证 ==============="
"$ADB" exec-out screencap -p > "$SHOT_DIR/01_launch.png" 2>/dev/null
echo "已保存 $SHOT_DIR/01_launch.png ($(stat -c%s "$SHOT_DIR/01_launch.png" 2>/dev/null || echo '?') 字节)"

echo ""
echo "=============== 运行期日志（错误/崩溃排查） ==============="
"$ADB" logcat -d -t 200 2>/dev/null | grep -iE "askway|AndroidRuntime|FATAL" | tail -25

echo ""
echo "完成。模拟器仍在运行，可按需继续手动验证。"
echo "关闭模拟器：$ADB emu kill"
