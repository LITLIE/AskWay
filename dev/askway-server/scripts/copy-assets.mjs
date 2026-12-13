/**
 * scripts/copy-assets.mjs —— 构建后置步骤：把非 TS 资源复制进 dist/。
 *
 * 背景：`tsc` 只编译 .ts，不会复制 .sql 等静态资源；生产运行 `node dist/app.js`
 *       时需要 `dist/db/schema.sql`，否则启动建表失败（ENOENT）。
 * 做法：递归收集 `src/` 下的 `*.sql`，按相同相对路径复制到 `dist/`。
 * 说明：纯 Node（无第三方依赖），跨平台可用。
 */

import { readdirSync, statSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const srcDir = join(root, 'src');
const outDir = join(root, 'dist');

/** 需要复制的资源扩展名。 */
const ASSET_EXTENSIONS = ['.sql', '.json'];

/**
 * 递归收集匹配扩展名的文件。
 * @param {string} dir 起始目录
 * @returns {string[]} 绝对路径列表
 */
function collect(dir) {
  const result = [];
  if (!existsSync(dir)) return result;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      result.push(...collect(full));
    } else if (ASSET_EXTENSIONS.some((ext) => name.endsWith(ext))) {
      result.push(full);
    }
  }
  return result;
}

const files = collect(srcDir);
let copied = 0;
for (const file of files) {
  const rel = relative(srcDir, file);
  const target = join(outDir, rel);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(file, target);
  copied += 1;
  console.log(`[copy-assets] ${rel}`);
}
console.log(`[copy-assets] 完成：复制 ${copied} 个资源 → dist/`);
