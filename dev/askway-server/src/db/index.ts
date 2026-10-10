/**
 * db/index.ts —— SQLite 连接（better-sqlite3）
 *
 * 特性：
 *   - 单例连接，全进程复用
 *   - WAL 模式提升并发读性能
 *   - 启动时执行 schema.sql 建表（幂等，CREATE TABLE IF NOT EXISTS）
 */

import Database from 'better-sqlite3';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appConfig } from '../config.js';
import { logger } from '../shared/logger.js';
import { migratePublicCoordinates } from './public-coordinates.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/** 项目根目录（src/db/ → 上溯两级）。 */
const SERVER_ROOT = resolve(__dirname, '..', '..');

/** 单例连接。 */
let db: Database.Database | null = null;

/** 解析数据库文件的绝对路径。 */
export function resolveDbPath(): string {
  const raw = appConfig.dbPath;
  return resolve(SERVER_ROOT, raw);
}

/**
 * 初始化数据库：建目录 → 打开连接 → 设置 PRAGMA → 执行建表 DDL。
 * 幂等：重复调用不会重复建表、不会重复打开连接。
 * @returns {Database.Database} 数据库连接句柄
 */
export function initDatabase(): Database.Database {
  if (db) return db;

  const dbFile = resolveDbPath();
  const dir = dirname(dbFile);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  db = new Database(dbFile);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('synchronous = NORMAL');

  // 执行建表 DDL（幂等）
  const ddl = readFileSync(resolveSchemaPath(), 'utf8');
  db.exec(ddl);

  const connection = db;
  connection.transaction(() => {
    const addColumn = (table: string, name: string, definition: string) => {
      const columns = connection.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
      if (!columns.some((column) => column.name === name)) connection.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
    };
    addColumn('PREFERENCE', 'allowed_modes', `TEXT NOT NULL DEFAULT '["WALK","BIKE","BUS"]'`);
    addColumn('PREFERENCE', 'field_notes', `TEXT NOT NULL DEFAULT '{}'`);
    addColumn('PREFERENCE', 'unresolved_places', `TEXT NOT NULL DEFAULT '{"mustVisit":[],"avoidVisit":[]}'`);
    addColumn('ATTRACTION', 'pet_policy', `TEXT NOT NULL DEFAULT 'UNKNOWN'`);
    addColumn('TRIP_VERSION', 'journey_snapshot', `TEXT NOT NULL DEFAULT '{}'`);
    migratePublicCoordinates(connection);
    connection.pragma('user_version = 3');
  })();

  logger.info(`SQLite 已就绪 → ${dbFile}`);
  return db;
}

/**
 * 解析 schema.sql 的绝对路径。
 *
 * 兼容两种运行形态：
 *   - 开发（tsx 直跑 src）：schema 与 db/index.ts 同目录（`src/db/schema.sql`）
 *   - 生产（node dist）：构建会把 schema.sql 复制到 `dist/db/`；若缺失则回退到源码目录
 * @returns schema.sql 的绝对路径
 * @throws {Error} 两处均不存在时抛出，便于定位构建缺失
 */
function resolveSchemaPath(): string {
  const candidates = [
    resolve(__dirname, 'schema.sql'),
    resolve(SERVER_ROOT, 'src', 'db', 'schema.sql'),
    resolve(SERVER_ROOT, 'dist', 'db', 'schema.sql'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(`未找到 schema.sql，已尝试：${candidates.join(' | ')}`);
}

/**
 * 获取已初始化的数据库连接；未初始化时自动初始化。
 * @returns {Database.Database} 数据库连接句柄
 */
export function getDb(): Database.Database {
  if (!db) {
    return initDatabase();
  }
  return db;
}

/** 关闭数据库连接（进程退出时调用）。 */
export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
    logger.info('SQLite 连接已关闭');
  }
}
