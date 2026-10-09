#!/usr/bin/env node
/**
 * get-sha1.mjs —— 提取 Keystore 的 SHA1（供高德 Android Key 绑定使用）
 *
 * 用法：
 *   node scripts/get-sha1.mjs                # 默认输出 debug keystore 的 SHA1
 *   node scripts/get-sha1.mjs <keystore路径> [alias] [storepass]
 *
 * 说明：
 *   - debug  keystore 默认位于 $HOME/.android/debug.keystore，别名 androiddebugkey
 *   - release keystore 由 T05 生成，落 D 盘，切勿写 C 盘
 *   - 高德 Android Key 与「包名 + SHA1」强绑定，debug / release 需各绑一组
 *
 * 约束：本脚本只读 keystore、只调用 keytool，不向 C 盘写入任何文件。
 */

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

/** 默认 debug keystore 路径（Android 约定的本机默认值）。 */
const DEFAULT_DEBUG_KEYSTORE = join(homedir(), '.android', 'debug.keystore');
const DEFAULT_DEBUG_ALIAS = 'androiddebugkey';
const DEFAULT_DEBUG_PASS = 'android';

/**
 * 解析 keytool 可执行文件路径。
 * 优先使用 $JAVA_HOME/bin/keytool；否则回退 PATH 中的 keytool。
 * @returns {string} keytool 可执行文件路径或命令名
 */
function resolveKeytool() {
  const javaHome = process.env.JAVA_HOME;
  if (javaHome) {
    const candidate = join(javaHome, 'bin', process.platform === 'win32' ? 'keytool.exe' : 'keytool');
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return 'keytool';
}

/**
 * 解析命令行参数，得到 keystore 路径、别名与口令。
 * @returns {{keystore: string, alias: string, storepass: string, isDebug: boolean}}
 */
function parseArgs() {
  const [, , keystoreArg, aliasArg, passArg] = process.argv;
  if (keystoreArg) {
    return {
      keystore: resolve(keystoreArg),
      alias: aliasArg || 'askway',
      storepass: passArg || '',
      isDebug: false,
    };
  }
  return {
    keystore: DEFAULT_DEBUG_KEYSTORE,
    alias: DEFAULT_DEBUG_ALIAS,
    storepass: DEFAULT_DEBUG_PASS,
    isDebug: true,
  };
}

/**
 * 调用 keytool 提取 SHA1。
 * @param {string} keystore keystore 文件绝对路径
 * @param {string} alias 别名
 * @param {string} storepass store 口令
 * @returns {string} 形如 "54:DD:AD:...:6C" 的 SHA1 字符串；未命中返回空串
 */
function extractSha1(keystore, alias, storepass) {
  const args = ['-list', '-v', '-keystore', keystore, '-alias', alias];
  if (storepass) {
    args.push('-storepass', storepass);
  }
  const keytool = resolveKeytool();
  let output = '';
  try {
    output = execFileSync(keytool, args, { encoding: 'utf8' });
  } catch (err) {
    console.error(`[get-sha1] 错误：keytool 执行失败（${keytool}）。`);
    console.error('[get-sha1] 请设置 JAVA_HOME 指向 JDK21，或把 keytool 加入 PATH。');
    console.error(`[get-sha1] 原始错误：${err instanceof Error ? err.message : String(err)}`);
    process.exit(3);
  }
  // 兼容中英文输出：优先匹配 "SHA1:" 行
  const match = output.match(/SHA1:\s*([0-9A-Fa-f:]{59})/);
  return match ? match[1].toUpperCase() : '';
}

/**
 * 主流程：定位 keystore、提取 SHA1 并打印。
 */
function main() {
  const { keystore, alias, storepass, isDebug } = parseArgs();
  const label = isDebug ? 'debug' : 'release';

  console.log(`[get-sha1] keystore = ${keystore}`);
  console.log(`[get-sha1] alias    = ${alias}`);

  if (!existsSync(keystore)) {
    console.error(`[get-sha1] 错误：keystore 不存在 → ${keystore}`);
    console.error(
      isDebug
        ? '[get-sha1] 提示：debug keystore 通常由首次 Android 构建自动生成。'
        : '[get-sha1] 提示：release keystore 需先执行 keytool -genkeypair 生成（务必落 D 盘）。'
    );
    process.exit(1);
  }

  const sha1 = extractSha1(keystore, alias, storepass);
  if (!sha1) {
    console.error('[get-sha1] 错误：未能从 keytool 输出中解析出 SHA1。');
    process.exit(2);
  }

  console.log('----------------------------------------------------------');
  console.log(`[get-sha1] ${label} SHA1 = ${sha1}`);
  console.log('----------------------------------------------------------');
  console.log('[get-sha1] 请将「包名 com.askway.app + 上表 SHA1」填入高德控制台绑定 Android Key。');
}

main();
