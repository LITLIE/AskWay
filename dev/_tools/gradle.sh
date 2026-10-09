#!/usr/bin/env bash
# 封装本机可用的 Gradle 8.5 调用。
#
# 背景：项目自带 gradlew 在本机 Git-Bash(sh) 下会因 DEFAULT_JVM_OPTS 引号展开异常而
# 报 `ClassNotFoundException: "-Xmx64m"`；且 wrapper 会尝试把发行版重新下载到 C 盘
# （违反“不得在 C 盘新增文件”约束）。
# 因此统一改用 D 盘离线发行版：D:/AAAhaowande/.tools/gradle-8.5。
# 依赖缓存仍复用默认 ~/.gradle（未设置 GRADLE_USER_HOME）。
set -u
export JAVA_HOME="${JAVA_HOME:-C:/Program Files/Eclipse Adoptium/jdk-21.0.10.7-hotspot}"
export ANDROID_HOME="${ANDROID_HOME:-D:/AndroidSdk/Sdk}"
export PATH="/d/AAA大三上/.node22shim:$JAVA_HOME/bin:$PATH"

GRADLE_BIN="D:/AAAhaowande/.tools/gradle-8.5/bin/gradle"

PROXY_ARGS=()
if [ -n "${http_proxy:-}" ]; then
  proxy_host=$(printf '%s' "$http_proxy" | sed -E 's#^https?://##; s#:.*##')
  proxy_port=$(printf '%s' "$http_proxy" | sed -E 's#^https?://[^:]+:##; s#/.*##')
  PROXY_ARGS=(-Dhttp.proxyHost="$proxy_host" -Dhttp.proxyPort="$proxy_port" \
              -Dhttps.proxyHost="$proxy_host" -Dhttps.proxyPort="$proxy_port")
fi

exec "$GRADLE_BIN" "${PROXY_ARGS[@]}" "$@"
